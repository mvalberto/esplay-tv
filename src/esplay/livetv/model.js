// EsPlay's live TV: what its cards say, the sorts of a tag's channels and the tags' look.
import $L from '../../services/i18n.js'
import { getImageUrl } from '../../utils/helpers.js'

export const RED = '#e71414ff'
export const CARD = '#18181bff'
export const CHIP = '#1c1c20ff'
export const EDGE = '#2e2e34ff'
export const MUTED = '#a1a1aaff'

export const itemsOf = (result) => (Array.isArray(result) ? result : (result && result.Items) || [])

const date = (raw) => (raw ? new Date(raw) : null)
const two = (n) => (n < 10 ? '0' + n : '' + n)
const hm = (d) => two(d.getHours()) + ':' + two(d.getMinutes())
export const timeRange = (program) => {
  const start = date(program.StartDate)
  const end = date(program.EndDate)
  return start && end ? hm(start) + ' – ' + hm(end) : ''
}
export const isAiring = (program, now = Date.now()) => date(program.StartDate) <= now && date(program.EndDate) > now
export const progressOf = (program) => {
  const start = date(program && program.StartDate)
  const end = date(program && program.EndDate)
  if (!start || !end || end <= start) return 0
  return Math.max(0, Math.min(1, (Date.now() - start) / (end - start)))
}
export const dayOf = (program) => {
  const start = date(program.StartDate)
  return start ? start.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' }) : ''
}

// "01 TDT|AUTONÓMICOS" shows its number in red and the rest in white. Any other name is whole.
export const tagParts = (name) => {
  const match = /^(\d+)\s+(.+)$/.exec(name || '')
  return match ? { number: match[1], label: match[2] } : { number: '', label: name || '' }
}
export const tagThumb = (server, tag, maxWidth) =>
  tag && tag.ImageTags && tag.ImageTags.Thumb ? getImageUrl(server, tag.Id, 'Thumb', { maxWidth, tag: tag.ImageTags.Thumb }) : ''
export const channelLogo = (server, id, tag) => (tag ? getImageUrl(server, id, 'Primary', { maxHeight: 160, tag }) : '')

// A channel's card: its logo, its name and what it airs.
export const channelCard = (server, channel) => {
  const program = channel.CurrentProgram
  return {
    k: channel.Id,
    logo: channelLogo(server, channel.Id, channel.ImageTags && channel.ImageTags.Primary),
    poster: '',
    name: channel.Name || '',
    title: channel.Name || '',
    sub: program ? program.Name || '' : $L('No guide information'),
    progress: program ? progressOf(program) : -1,
    raw: channel,
  }
}
// A program airing now: its poster, or its channel's logo when it has none.
export const programCard = (server, program) => {
  const tag = program.ImageTags && program.ImageTags.Primary
  return {
    k: program.Id,
    logo: channelLogo(server, program.ChannelId, program.ChannelPrimaryImageTag),
    poster: tag ? getImageUrl(server, program.Id, 'Primary', { maxWidth: 360, tag }) : '',
    name: program.ChannelName || '',
    title: program.Name || '',
    sub: [program.ChannelName, timeRange(program)].filter(Boolean).join(' · '),
    progress: progressOf(program),
    live: true,
    raw: program,
  }
}

export const SORTS = ['server', 'number', 'name', 'endsSoon', 'favorites']
export const sortLabel = (sort) =>
  ({ number: $L('Channel number'), name: $L('Name'), endsSoon: $L('Ending soonest'), favorites: $L('Favorites first') })[sort] || $L('As on the server')

const channelNumber = (channel) => {
  const n = parseFloat(String(channel.ChannelNumber || channel.Number || '').trim())
  return isNaN(n) ? Infinity : n
}
// The name without its country prefix (|ES|, ES-AV|, [ES-P]...), so AMC sorts under A whatever feed it is.
const sortName = (channel) => (channel.Name || '').replace(/^\s*[[|]?[A-Za-z]{2}(-[A-Za-z]+)?[\]|]\s*/, '').trim().toLowerCase()
const timeLeft = (channel) => {
  const end = channel.CurrentProgram && channel.CurrentProgram.EndDate
  return end ? new Date(end) - Date.now() : Infinity
}
const byValue = (valueOf) => (a, b) => {
  const x = valueOf(a)
  const y = valueOf(b)
  return x === y ? 0 : x < y ? -1 : 1
}
const COMPARE = {
  number: byValue(channelNumber),
  name: byValue(sortName),
  endsSoon: byValue(timeLeft),
  favorites: byValue((c) => (c.UserData && c.UserData.IsFavorite ? 0 : 1)),
}
// Ties keep the server's order.
export const sortChannels = (channels, sort) =>
  COMPARE[sort]
    ? channels
        .map((channel, index) => ({ channel, index }))
        .sort((a, b) => COMPARE[sort](a.channel, b.channel) || a.index - b.index)
        .map((entry) => entry.channel)
    : channels
