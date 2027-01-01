// EsPlay: the settings the app keeps out of sight, by row id or setting key, and its own About rows.
import $L from '../services/i18n.js'

const HIDDEN_CATEGORIES = ['integrations']
const HIDDEN_ROWS = [
  'theme', 'themeSelection', 'themeStore', 'focusBorderColor', 'visualTheme', 'customThemeId', 'themeScreenLayouts', 'themeMediaBarLayout',
  'mediaBar', 'externalSources', 'imdbLists', 'externalTmdbLists', 'seasonalRow', 'externalCalendars', 'seerrHomeRows', 'externalCustomRows',
  'maxBitrate', 'maxVideoResolution', 'preferTranscode', 'forceDirectPlay',
  'updateNotificationsEnabled', 'checkForUpdates', 'reportIssue', 'runSetupAgain', 'joinDiscord', 'supportMoonfin', 'privacyPolicy',
  'sourceCode', 'licenses', 'showSeerrButton', 'showCalendarButton', 'moonbaseAddress',
]

const link = (kind, id, label, desc, icon, url) => ({ kind, id, label, desc, icon, action: (ctx) => ctx.actions.openQrLink(label(), url, `setting-${id}`) })
const ownRows = (kind) => ({
  appInfo: [
    link(kind, 'esplaySource', () => $L('Source Code'), () => 'github.com/mvalberto/esplay-tv', 'code', 'https://github.com/mvalberto/esplay-tv'),
    link(kind, 'basedOnMoonfin', () => $L('Based on Moonfin'), () => 'github.com/Moonfin-Client/Smart-TV', 'code', 'https://github.com/Moonfin-Client/Smart-TV'),
  ],
  legal: [
    link(kind, 'esplayLicense', () => $L('Licenses'), () => $L('Open-source license notices'), 'description', 'https://github.com/mvalberto/esplay-tv/blob/esplay/LICENSE'),
  ],
})

export const esplaySchema = (schema, KIND) => {
  const own = ownRows(KIND.NAV)
  const rowsOf = (sub) => {
    const shown = sub.rows.filter((row) => HIDDEN_ROWS.indexOf(row.id) < 0 && HIDDEN_ROWS.indexOf(row.key) < 0)
    if (sub.id !== 'about') return shown
    return shown.reduce((out, row) => out.concat(row, row.id === 'platform' ? own.appInfo : row.id === 'legal' ? own.legal : []), [])
  }
  return schema
    .filter((category) => HIDDEN_CATEGORIES.indexOf(category.id) < 0)
    .map((category) => ({ ...category, subcategories: category.subcategories.map((sub) => (sub.rows ? { ...sub, rows: rowsOf(sub) } : sub)) }))
}
