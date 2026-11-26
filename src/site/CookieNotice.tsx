import {useEffect, useRef, useState} from 'react'
import {SiteArrow} from './controls'
import {readCookiePreference, saveCookiePreference} from './cookie-preferences.js'
import './cookie-notice.css'

export default function CookieNotice({hidden = false}: {hidden?: boolean}) {
  const [preference, setPreference] = useState(() => {
    try { return readCookiePreference(window.localStorage) } catch { return null }
  })
  const [open, setOpen] = useState(false)
  const [analytics, setAnalytics] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const siteRoot = import.meta.env.DEV ? new URL('/', location.href) : new URL(/* @vite-ignore */ '../', import.meta.url)
  const policyHref = new URL('privacy/#cookies', siteRoot).href

  function save(allowed: boolean) {
    let value
    try { value = saveCookiePreference(window.localStorage, allowed) }
    catch { value = saveCookiePreference(null, allowed) }
    setPreference(value)
    setOpen(false)
    // Future analytics integration must check this preference before loading its script.
    window.dispatchEvent(new CustomEvent('tfm:cookie-preference', {detail: value}))
  }

  useEffect(() => {
    const showSettings = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-cookie-settings]')) return
      event.preventDefault()
      setAnalytics(preference?.analytics === true)
      setOpen(true)
    }
    const sync = () => {
      try { setPreference(readCookiePreference(window.localStorage)) } catch { setPreference(null) }
    }
    document.addEventListener('click', showSettings)
    window.addEventListener('storage', sync)
    return () => {
      document.removeEventListener('click', showSettings)
      window.removeEventListener('storage', sync)
    }
  }, [preference])

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  return <>
    {!preference && !hidden && !open && <aside className="tfm-cookie-notice" aria-label="Файлы cookie">
      <p>Используем cookie для улучшения сайта. <a href={policyHref}>Подробнее</a></p>
      <button type="button" onClick={() => save(true)}>Хорошо <SiteArrow className="tfm-cookie-arrow" /></button>
    </aside>}
    <dialog ref={dialog} className="tfm-cookie-dialog" aria-labelledby="tfm-cookie-title"
      onCancel={() => setOpen(false)} onClose={() => setOpen(false)}>
      <button className="tfm-cookie-close" type="button" aria-label="Закрыть настройки cookie" onClick={() => setOpen(false)}>×</button>
      <h2 id="tfm-cookie-title">Настройки cookie</h2>
      <p>Сохраняем ваш выбор в браузере. Сайт и отправка заявок работают при любом выборе.</p>
      <label className="tfm-cookie-option">
        <input type="checkbox" checked={analytics} onChange={event => setAnalytics(event.target.checked)} />
        <span><strong>Статистика посещений</strong><span>Разрешить Яндекс Метрику после её подключения. Сейчас счётчик на сайте не установлен.</span></span>
      </label>
      <p><a href={policyHref}>Подробнее о cookie и Яндекс Метрике</a></p>
      <div className="tfm-cookie-settings-actions">
        <button type="button" onClick={() => save(false)}>Без аналитики</button>
        <button type="button" className="tfm-cookie-save" onClick={() => save(analytics)}>Сохранить выбор</button>
      </div>
    </dialog>
  </>
}
