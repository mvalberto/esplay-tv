// EsPlay: the app shows its own name wherever Moonfin's strings name Moonfin or its plugin, except
// where About credits it.
const CREDIT = /^Based on Moonfin/
const NAMES = /Moonfin|Moonbase/g

export const branded = (key, text) => (typeof text === 'string' && !CREDIT.test(key) ? text.replace(NAMES, 'EsPlay') : text)
