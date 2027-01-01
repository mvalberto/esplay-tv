import assert from 'node:assert/strict'
import { serverGenres, withMergedGenres, withSpanishGenres } from './genreMerge.js'

const list = withMergedGenres({ Items: [{ Id: 1, Name: 'Action' }, { Id: 2, Name: 'Acción' }, { Id: 3, Name: 'Drama' }] })
assert.deepEqual(list.Items.map((g) => g.Name), ['Acción', 'Drama'])
assert.equal(serverGenres('Acción'), 'Action|Acción')
assert.equal(serverGenres('Drama'), 'Drama')
assert.equal(serverGenres('Otro'), 'Otro')
assert.equal(serverGenres(''), '')
assert.deepEqual(withSpanishGenres({ Items: [{ Genres: ['Action', 'Acción', 'War'] }] }).Items[0].Genres, ['Acción', 'Bélica'])
console.log('genreMerge ok')
