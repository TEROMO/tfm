// Selected from the galleries supplied by the factory. See public/media/factory/sources.json.
export const factoryMedia = Object.fromEntries([
  'production', 'embroidery-detail', 'studio', 'tee-black', 'tee-front',
  'tee-colour', 'tee-grey', 'tee-logo', 'tee-lifestyle', 'hoodie',
  'sweatshirt', 'polo', 'polo-detail', 'jacket', 'terry', 'towel',
  'bag', 'patch', 'cap', 'cap-white', 'hat', 'sport', 'sport-detail',
  'cap-video-poster',
].map(name => [name, `/media/factory/${name}.webp`]))

export const factoryWorks = [
  { image: 'tee-black', title: 'Футболки с логотипом', category: 'Одежда', detail: 'Крупное нанесение на спине и лаконичная деталь спереди.' },
  { image: 'cap', title: 'Вышивка на бейсболках', category: 'Головные уборы', detail: 'Логотип и небольшие детали на готовой основе.' },
  { image: 'sport', title: 'Спортивная форма', category: 'Одежда', detail: 'Командная одежда с индивидуальным оформлением.' },
  { image: 'tee-colour', title: 'Фактурные футболки', category: 'Одежда', detail: 'Цвет, фактура и вышивка в одной вещи.' },
  { image: 'polo', title: 'Поло для команды', category: 'Одежда', detail: 'Готовые изделия с аккуратным нанесением логотипа.' },
  { image: 'bag', title: 'Брендированный рюкзак', category: 'Аксессуары', detail: 'Практичный мерч для повседневного использования.' },
  { image: 'patch', title: 'Шевроны и нашивки', category: 'Аксессуары', detail: 'Вышитые знаки и детали для одежды и экипировки.' },
  { image: 'terry', title: 'Банный текстиль', category: 'Текстиль', detail: 'Вышивка на халатах и махровых изделиях.' },
  { image: 'jacket', title: 'Одежда для работы', category: 'Одежда', detail: 'Логотип на верхней одежде и форме.' },
]

// A category fallback must never put a hoodie on a T-shirt or polo page.
export function productMedia(product, category) {
  const byProduct = {
    'Футболки': ['tee-black', 'tee-front', 'tee-grey', 'tee-colour'],
    'Худи': ['hoodie', 'hoodie', 'sweatshirt', 'production'],
    'Свитшоты': ['sweatshirt', 'sweatshirt', 'hoodie', 'production'],
    'Поло': ['polo', 'polo', 'polo-detail', 'production'],
    'Спецодежда': ['jacket', 'jacket', 'production', 'patch'],
    'Шапки': ['hat', 'hat', 'patch', 'production'],
    'Нашивки': ['patch', 'patch', 'embroidery-detail', 'production'],
  }
  const byCategory = {
    'Рюкзаки и сумки': ['bag', 'bag', 'patch', 'production'],
    'Головные уборы': ['cap', 'cap', 'cap-white', 'cap-video-poster'],
    'Верхняя одежда': ['jacket', 'jacket', 'hoodie', 'patch'],
    'Аксессуары': ['patch', 'patch', 'bag', 'towel'],
  }
  const [hero, ...images] = byProduct[product] ?? byCategory[category] ?? byProduct['Футболки']
  return { hero: factoryMedia[hero], images: images.map(name => factoryMedia[name]) }
}
