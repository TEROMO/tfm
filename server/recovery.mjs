import fs from 'node:fs';
import {createHmac, randomBytes, randomInt, timingSafeEqual} from 'node:crypto';
import {atomicWrite} from './store.mjs';
import {createSMTPTransport} from './leads.mjs';

const fail = (message, status = 400) => { throw Object.assign(new Error(message), {status}); };
const invalid = () => fail('Код неверный или срок его действия истёк. Запросите новый код.');

export function createRecoveryMailer(env = process.env) {
  if (!env.ADMIN_RECOVERY_EMAIL || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.ADMIN_RECOVERY_EMAIL)) return null;
  const transport = createSMTPTransport(env);
  if (!transport) return null;
  return async ({type, code}) => {
    const result = await transport.sendMail({
      from: {name:'Тюменская фабрика мерча', address:env.SMTP_USER},
      to: env.ADMIN_RECOVERY_EMAIL,
      subject: type === 'code' ? 'ТФМ — код восстановления пароля' : 'ТФМ — пароль админки изменён',
      text: type === 'code'
        ? `Код восстановления пароля админки ТФМ: ${code}\n\nКод действует 10 минут и может быть использован один раз.\nВведите его в окне восстановления, где вы запросили код.\nЕсли вы не запрашивали сброс пароля, проигнорируйте это письмо. Текущий пароль продолжает работать.`
        : 'Пароль админки ТФМ изменён через восстановление по почте. Все предыдущие сессии завершены.\n\nЕсли вы не меняли пароль, обратитесь к администратору сервера и проверьте безопасность почтового ящика.',
    });
    if (!result.accepted?.length || result.rejected?.length) throw new Error('Recovery mail rejected');
  };
}

export function createRecovery({send = createRecoveryMailer(), stateFile, now = Date.now} = {}) {
  const secret = randomBytes(32);
  const challenges = new Map();
  const ipAttempts = new Map();
  let sent = [];
  if (stateFile && fs.existsSync(stateFile)) {
    const input = JSON.parse(fs.readFileSync(stateFile,'utf8'));
    if (Array.isArray(input.sent)) sent = input.sent.filter(value => Number.isFinite(value) && value > now() - 3600000);
  }
  const digest = (id, code) => createHmac('sha256',secret).update(id+':'+code).digest();
  function limit(ip, kind, maximum, window) {
    const current = now();
    for (const [key, value] of ipAttempts) if (value.until <= current) ipAttempts.delete(key);
    const key = kind+':'+ip;
    const record = ipAttempts.get(key) || {count:0,until:current+window};
    if (record.count >= maximum || ipAttempts.size >= 10000) fail('Слишком много попыток. Попробуйте позже.',429);
    record.count++;ipAttempts.set(key,record);
  }
  return {
    available: !!send,
    async request(ip) {
      if (!send) fail('Восстановление по почте пока не настроено.',503);
      limit(ip,'request',5,3600000);
      const current=now();
      sent=sent.filter(value=>value>current-3600000);
      if (sent.length>=3 || (sent.length && current-sent.at(-1)<60000)) fail('Код уже запрошен. Повторная отправка доступна через минуту, не более трёх раз в час.',429);
      // Reserve the delivery allowance before awaiting SMTP, including across server restarts.
      sent.push(current);
      if(stateFile) atomicWrite(stateFile,JSON.stringify({sent})+'\n');
      for(const [id, value] of challenges)if(value.expires<=current)challenges.delete(id);
      const id=randomBytes(32).toString('hex');
      const code=randomInt(0,100000000).toString().padStart(8,'0');
      challenges.set(id,{hash:digest(id,code),expires:current+10*60000,attempts:0});
      try {await send({type:'code',code});}
      catch {challenges.delete(id);fail('Не удалось отправить код. Попробуйте позже.',502);}
      return {requestId:id,expiresIn:600,retryAfter:60};
    },
    consume(ip,id,code) {
      limit(ip,'verify',20,15*60000);
      if(typeof id!=='string'||!/^[a-f0-9]{64}$/.test(id))invalid();
      const value=challenges.get(id);
      if(!value || value.expires<=now() || value.attempts>=5){challenges.delete(id);invalid();}
      value.attempts++;
      if(typeof code!=='string'||!/^\d{8}$/.test(code)||!timingSafeEqual(value.hash,digest(id,code))){if(value.attempts>=5)challenges.delete(id);invalid();}
      // Invalidate every outstanding code synchronously before hashing/writing the new password.
      challenges.clear();
    },
    async notifyChanged() {try {await send?.({type:'changed'});}catch {console.error('Password change notification delivery failed');}},
  };
}
