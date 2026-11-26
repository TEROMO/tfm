import nodemailer from 'nodemailer';
import { randomUUID } from 'node:crypto';

const reject = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const fields = {
  name: ['Имя', 120], contact: ['Контакт', 200], message: ['Задача', 5000],
  company: ['Компания', 200], city: ['Город', 120], phone: ['Телефон', 80],
  email: ['Email', 254], audience: ['Для кого', 1000], occasion: ['Событие', 1000],
  design: ['Дизайн', 1000], quantity: ['Тираж', 120], budget: ['Бюджет', 120],
  deadline: ['Срок', 120],
};

export function createSMTPTransport(env = process.env) {
  if (!env.SMTP_USER || !env.SMTP_PASSWORD) return null;
  return nodemailer.createTransport({
    host: env.SMTP_HOST || 'smtp.mail.ru', port: Number(env.SMTP_PORT || 465), secure: true,
    tls: { servername: env.SMTP_TLS_SERVERNAME || env.SMTP_HOST || 'smtp.mail.ru', minVersion: 'TLSv1.2' },
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    disableFileAccess: true, disableUrlAccess: true,
  });
}

export function createLeadMailer(env = process.env) {
  if (!env.LEAD_TO) return null;
  const transport = createSMTPTransport(env);
  if (!transport) return null;
  return async lead => {
    const result = await transport.sendMail({
      from: { name: 'Тюменская фабрика мерча', address: env.SMTP_USER },
      to: env.LEAD_TO,
      subject: `Новая заявка с сайта: ${lead.kind === 'quiz' ? 'расчёт проекта' : 'примеры работ'}`,
      text: [`Заявка № ${lead.id}`, `Дата: ${new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Omsk' }).format(new Date())} (Омск)`, `Страница: ${lead.page}`,
        '', ...Object.entries(lead.fields).map(([key, value]) => `${fields[key][0]}: ${value}`),
        '', 'Посетитель подтвердил согласие на обработку данных для ответа на заявку.'].join('\n'),
    });
    if (!result.accepted?.length || result.rejected?.length) throw new Error('SMTP rejected recipient');
  };
}

export function createLeadHandler({ send = createLeadMailer(), origin, trustProxy = false } = {}) {
  const attempts = new Map();
  let concurrent = 0;
  let global = { count: 0, until: 0 };
  return async (req, res) => {
    if (req.method !== 'POST') reject('Метод недоступен.', 405);
    const expected = origin || `http://${req.headers.host}`;
    if (req.headers.origin !== expected) reject('Запрос с другого сайта запрещён.', 403);
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') reject('Неверный формат запроса.', 415);
    const now = Date.now();
    for (const [key, item] of attempts) if (item.until < now) attempts.delete(key);
    const ip = String(trustProxy ? req.headers['x-real-ip'] ?? req.socket.remoteAddress : req.socket.remoteAddress);
    const record = attempts.get(ip) || { count: 0, until: now + 15 * 60000 };
    if (global.until < now) global = { count: 0, until: now + 3600000 };
    if (record.count >= 5 || global.count >= 60 || concurrent >= 3 || attempts.size >= 10000) {
      res.setHeader('Retry-After', '900');
      reject('Слишком много заявок. Попробуйте позже.', 429);
    }
    record.count++; attempts.set(ip, record);
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 16384) reject('Слишком большой текст заявки.', 413);
      chunks.push(chunk);
    }
    let input;
    try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { reject('Неверный формат заявки.'); }
    if (!input || typeof input !== 'object' || Array.isArray(input)) reject('Неверный формат заявки.');
    if (input.website) reject('Не удалось отправить заявку.');
    if (input.consent !== true) reject('Подтвердите согласие на обработку данных.');
    if (!['lead', 'quiz'].includes(input.kind)) reject('Неверный тип заявки.');
    const values = {};
    for (const [key, [, max]] of Object.entries(fields)) {
      let value = input.fields?.[key];
      if (Array.isArray(value) && value.every(item => typeof item === 'string')) value = value.join(', ');
      if (value === undefined || value === '') continue;
      if (typeof value !== 'string' || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) reject('Проверьте поля заявки.');
      if (value.trim()) values[key] = value.trim();
    }
    if (!values.name || (input.kind === 'lead' && (!values.contact || !values.message))) reject('Заполните обязательные поля.');
    if (input.kind === 'quiz' && (!values.company || !values.city || !values.phone || !values.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email))) reject('Проверьте контактные данные.');
    if (!send) reject('Отправка временно недоступна. Свяжитесь с нами по контактам на сайте.', 503);
    const lead = { id: randomUUID(), kind: input.kind, fields: values,
      page: typeof input.page === 'string' && /^\/(?!\/)/.test(input.page) ? input.page.slice(0, 300).split('?')[0] : '/' };
    global.count++; concurrent++;
    try { await send(lead); }
    catch { console.error('Lead mail delivery failed:', lead.id); reject('Не удалось отправить заявку. Попробуйте позже или свяжитесь с нами по телефону.', 502); }
    finally { concurrent--; }
    return { ok: true, id: lead.id };
  };
}
