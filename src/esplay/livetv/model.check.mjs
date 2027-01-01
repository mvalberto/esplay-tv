import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('.') && !/\.(m?js|json)$/.test(spec)) spec += '.js'
    return next(spec, ctx)
  },
  load(url, ctx, next) {
    return next(url, url.endsWith('.json') ? { ...ctx, importAttributes: { type: 'json' } } : ctx)
  },
})

const { tagParts, sortChannels, progressOf } = await import('./model.js')
assert.deepEqual(tagParts('01 TDT|AUTONÓMICOS'), { number: '01', label: 'TDT|AUTONÓMICOS' })
assert.deepEqual(tagParts('Cine'), { number: '', label: 'Cine' })
const list = [
  { Id: 'a', Name: '|ES| Zeta', ChannelNumber: '2' },
  { Id: 'b', Name: 'ES-AV| AMC', UserData: { IsFavorite: true } },
  { Id: 'c', Name: 'Boing', ChannelNumber: '10' },
]
const ids = (sort) => sortChannels(list, sort).map((c) => c.Id).join('')
assert.equal(ids('server'), 'abc')
assert.equal(ids('number'), 'acb')
assert.equal(ids('name'), 'bca')
assert.equal(ids('favorites'), 'bac')
assert.equal(ids('endsSoon'), 'abc')
const now = Date.now()
assert.ok(Math.abs(progressOf({ StartDate: new Date(now - 30000).toISOString(), EndDate: new Date(now + 30000).toISOString() }) - 0.5) < 0.05)
assert.equal(progressOf(null), 0)
console.log('esplay livetv model ok')
