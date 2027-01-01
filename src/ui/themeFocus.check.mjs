// Focus inks and the theme color key: node --conditions=browser src/ui/themeFocus.check.mjs
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { stubUnloadable } from '../../scripts/stubUnloadable.mjs'

stubUnloadable()
const storage = fileURLToPath(new URL('../services/storage.js', import.meta.url))
registerHooks({
  load(url, ctx, next) {
    if (url.startsWith('file:') && fileURLToPath(url) === storage) {
      return { format: 'module', shortCircuit: true, source: 'export const getFromStorage = async () => null\nexport const saveToStorage = async () => true' }
    }
    return next(url, ctx)
  },
})

const settings = await import('../state/settings.js')
const { theme, themeColorKey } = await import('./theme.js')
const use = (id, focusBorderColor = '') => {
  settings.update({ visualTheme: id, customThemeId: id, focusBorderColor })
  return theme()
}

// EsPlay's Focus Color is a light grey over its red accent, so a ring on an accent mark keeps it.
let t = use('moonfin')
assert.equal(t.focus, '#bcbcbcff')
assert.equal(t.focusOnAccent, t.focus)
// Neon Pulse's Focus Color is its accent, so a ring on an accent mark takes the page's ink.
t = use('neon_pulse')
assert.equal(t.focus, t.accent)
assert.equal(t.focusOnAccent, t.onBackground)
assert.notEqual(t.focusOnAccent, t.accent)
// Glass rings in white, which already stands apart from its blue accent.
t = use('glass')
assert.equal(t.focusOnAccent, t.focus)
// A Focus Color set apart from the accent is kept.
t = use('moonfin', '#ff9800')
assert.equal(t.focusOnAccent, '#ff9800ff')

// EsPlay's light grey takes black ink, as a bright orange does.
assert.equal(use('moonfin').onFocus, '#000000ff')
assert.equal(use('moonfin', '#ff9800').onFocus, '#000000ff')
assert.equal(use('moonfin', '#ffffff').onFocus, '#000000ff')

// A setting that isn't a color rebuilds theme() but leaves the key alone. A theme change moves it.
const before = use('moonfin')
const key = themeColorKey()
settings.update({ homeRowsSpacing: 'compact' })
assert.notEqual(theme(), before)
assert.equal(themeColorKey(), key)
use('neon_pulse')
assert.notEqual(themeColorKey(), key)
use('moonfin', '#ff9800')
assert.notEqual(themeColorKey(), key)

console.log('themeFocus ok')
