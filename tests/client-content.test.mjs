import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { factoryMedia, factoryWorks, productMedia } from '../src/site/client-media.js'
import { isImageURL } from '../src/blog/content.js'

test('client gallery references local, available factory assets', () => {
  for (const asset of Object.values(factoryMedia)) {
    assert.match(asset, /^\/media\/factory\/[a-z-]+\.webp$/)
    assert.ok(existsSync(new URL('../public' + asset, import.meta.url)), asset)
    assert.ok(isImageURL(asset), asset)
  }
  for (const work of factoryWorks) assert.ok(factoryMedia[work.image])
  assert.ok(!isImageURL('/media/factory/../admin.json'))
})

test('all T-shirt page images really come from the T-shirt selection', () => {
  const { hero, images } = productMedia('Футболки', 'Одежда')
  for (const image of [hero, ...images]) assert.match(image, /\/tee-[a-z]+\.webp$/)
  assert.equal(images.length, 3)
  assert.ok(!images.includes(factoryMedia.hoodie))
})

test('minimum order and methods match the client corrections', () => {
  const source = readFileSync(new URL('../src/site/ExistingSite.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /(?:от|От) 1 (?:шт|штук)/)
  assert.match(source, /от 10 шт/)
  assert.match(source, /От 10 штук/)
  assert.match(source, /min: `10`/)
  assert.match(source, /Number\(i\.quantity\) >= 10/)
  assert.doesNotMatch(source, /Термоперенос|images\.unsplash|Siberia Team/)
  assert.match(source, /Эмбоссинг/)
  assert.match(source, /ДТФ \/ Флекс/)
})
