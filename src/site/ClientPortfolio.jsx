import { useEffect, useRef, useState } from 'react'
import { ArrowLink, SiteArrow } from './controls'
import { factoryMedia, factoryWorks } from './client-media'
import './client-portfolio.css'

export function ClientPortfolio({ teaser = false }) {
  const [category, setCategory] = useState('Все')
  const [selected, setSelected] = useState(null)
  const dialog = useRef(null)
  const trigger = useRef(null)
  const works = teaser ? factoryWorks.slice(0, 3) : factoryWorks.filter(item => category === 'Все' || item.category === category)

  useEffect(() => {
    if (!selected || !dialog.current) return
    const modal = dialog.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    modal.showModal()
    return () => {
      modal.close()
      document.body.style.overflow = previousOverflow
      trigger.current?.focus()
    }
  }, [selected])

  return <section id="factory-works" className={`factory-portfolio ${teaser ? 'factory-portfolio--teaser' : ''}`}>
    {teaser && <div className="factory-portfolio-heading">
      <span className="font-mono text-[13px] uppercase tracking-[0.22em] text-ash">Из архива фабрики</span>
      <h2 className="mt-6 font-heading uppercase tracking-[-1px]">Вещи,<br />которые говорят<br />за бренд</h2>
      <p className="mt-7 max-w-md text-[16px] leading-relaxed text-ink/75">Вышивка, текстиль и мерч в деталях. Посмотрите примеры наших работ — каждое фото можно открыть крупнее.</p>
      {teaser && <div className="mt-8"><ArrowLink href="/cases/">Больше работ</ArrowLink></div>}
    </div>}
    <div>
      {!teaser && <div className="factory-work-filters" aria-label="Категории работ">
        {['Все', 'Одежда', 'Головные уборы', 'Аксессуары', 'Текстиль'].map(item => <button key={item} type="button" aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}
      </div>}
      <div className="factory-work-grid">
        {works.map((item, index) => <article key={item.image} className="factory-work-card">
          <button type="button" className="factory-work-open" aria-label={`Открыть фото: ${item.title}`} onClick={event => { trigger.current = event.currentTarget; setSelected(item) }}>
            <div className="factory-work-photo"><img src={factoryMedia[item.image]} alt={item.title} width="1000" height="1250" loading="lazy" /><span className="factory-work-zoom" aria-hidden="true">↗</span></div>
            <div className="factory-work-caption"><div><h3 className="font-heading uppercase">{item.title}</h3><p>{item.detail}</p></div><span className="font-mono text-[11px] text-ash">{String(index + 1).padStart(2, '0')}</span></div>
          </button>
        </article>)}
        {teaser && <a href="#lead" data-quiz-open className="factory-work-cta"><span className="font-mono text-[11px] uppercase tracking-[0.2em]">От 10 штук</span><div className="font-heading uppercase">А что<br />сделаем<br />для вас?</div><span className="font-display uppercase">Обсудить проект <SiteArrow className="h-5 w-5" /></span></a>}
      </div>
    </div>
    <dialog ref={dialog} className="factory-photo-dialog" aria-label={selected?.title ?? 'Фото работы'} onCancel={() => setSelected(null)} onClick={event => { if (event.target === event.currentTarget) setSelected(null) }}>
      {selected && <div className="factory-photo-dialog-body"><button type="button" autoFocus className="factory-photo-close" aria-label="Закрыть фото" onClick={() => setSelected(null)}>×</button><img src={factoryMedia[selected.image]} alt={selected.title} /><div><h3 className="font-heading uppercase">{selected.title}</h3><p>{selected.detail}</p></div></div>}
    </dialog>
  </section>
}

