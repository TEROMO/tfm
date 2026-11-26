import { useState, useRef } from 'react';

export function useLeadRequest() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  async function submit(form, kind, fields, onSuccess) {
    if (busy.current) return;
    busy.current = true; setPending(true); setError('');
    try {
      const input = new FormData(form);
      const response = await fetch('/api/leads', {
        method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, fields, consent: input.get('consent') === 'on',
          website: input.get('website') || '', page: window.location.pathname }),
        signal: AbortSignal.timeout(25000),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) throw new Error(result?.error || 'Не удалось отправить заявку. Попробуйте позже.');
      onSuccess();
    } catch (error) {
      setError(error.name === 'TimeoutError' ? 'Не удалось получить подтверждение отправки. Проверьте связь или свяжитесь с нами по телефону.'
        : error instanceof TypeError ? 'Нет связи с сервером. Проверьте интернет и попробуйте снова.' : error.message);
    } finally { busy.current = false; setPending(false); }
  }
  return { pending, error, submit };
}
