// EsPlay: Home's live TV rows. The channel tags are low, wide cards with their number in red, after
// the live TV page itself, and what airs now is small wide cards with the channel's name under them.
// rowStack.js shapes the rows here and MediaRow draws the cards, without growing the focused one.
import $L from '../services/i18n.js'
import { Show, createMemo, createSignal } from 'solid-js'
import { Line } from './livetv/pieces.jsx'
import { channelLogo, progressOf, tagParts, tagThumb } from './livetv/model.js'
import { placeCards, withRaw } from '../ui/components/home/cards.js'
import { wrapLines } from '../ui/components/details/measure.js'
import { fontFor, textWidth } from '../ui/text.js'
import { getServerUrl } from '../services/jellyfinApi.js'
import { getImageUrl } from '../utils/helpers.js'

const TAG = { w: 300, h: 110 }
const PROGRAM = { w: 320, h: 180 }
const TITLE_ROOM = 34
const EDGE = 4
const RED = '#e71414ff'
const FRAME = '#1c1c20ff'
const COVER = { resizeMode: { type: 'cover' } }
const CONTAIN = { resizeMode: { type: 'contain' } }
// Darker on the left, where the tag's name sits. The renderer's angle is CSS's plus 180 degrees.
const NAME_SHADE = { angle: (270 * Math.PI) / 180, colors: [0x000000d9, 0x0000008c, 0x00000026], stops: [0, 0.55, 1] }
const LABEL = 22
const LABEL_MIN = 16

export const isLiveRow = (row) => (row.id === 'livetv' || row.id === 'onnow') && !row.isPlaceholder

const pictureUrls = (it, server) => {
  const tags = it.ImageTags || {}
  return ['Thumb', 'Primary'].filter((type) => tags[type]).map((type) => getImageUrl(server, it.Id, type, { tag: tags[type], maxWidth: 480, quality: 80 }))
}
// The name beside its number, smaller when its longest word wouldn't fit on a line.
const nameOf = (name, hasIcon) => {
  const { number, label } = tagParts(name)
  const x = 18 + (hasIcon ? 70 : number ? textWidth(number, 46, 'bold') + 16 : 0)
  const w = TAG.w - x - 18
  const longest = Math.max(...label.split(/\s+/).map((word) => textWidth(word, LABEL, 'bold')))
  const size = Math.max(LABEL_MIN, Math.min(LABEL, Math.floor((LABEL * w) / longest)))
  const lines = wrapLines(label, size, 'bold', w, 2).length
  return { number, label, x, w, size, lines }
}

export const shapeLiveRow = (row) => {
  const cards = row.items.map((it, i) => {
    const program = row.id === 'onnow'
    const size = program ? PROGRAM : TAG
    const server = it._serverUrl || getServerUrl()
    return withRaw({
      key: `${it.Id || i}-${i}`,
      idx: i,
      live: program ? 'program' : it.esplayTagId ? 'tag' : 'page',
      w: size.w,
      ew: size.w,
      h: size.h,
      focusLines: [],
      pictures: program ? pictureUrls(it, server) : [tagThumb(server, it.esplayTagId ? it : null, 480)].filter(Boolean),
      logo: program ? channelLogo(server, it.ChannelId, it.ChannelPrimaryImageTag) : '',
      title: program ? it.ChannelName || it.Name || '' : '',
      progress: program ? progressOf(it) : 0,
      name: program ? null : nameOf(it.Name || '', !it.esplayTagId),
    }, it)
  })
  return { ...row, cards: placeCards(cards), seeAll: null }
}
export const liveRowBox = (row, look, { first = false } = {}) => {
  const program = row.id === 'onnow'
  const scrollerY = (first ? 40 : 0) + 40
  const laneH = 10 + (program ? PROGRAM.h + TITLE_ROOM : TAG.h) + look.modernItemsBottom
  return { titleY: scrollerY - 34, subtitleY: 0, scrollerY, cardsY: scrollerY + 10, laneH, panelY: 0, h: scrollerY + laneH + (look.spacing || 0), top: 0 }
}

export default function LiveCard(props) {
  const c = () => props.card
  const radius = () => props.look.modernRadius
  // A picture that fails hands over to the next one, then to the channel's logo and its name.
  const [failed, setFailed] = createSignal(0)
  const picture = createMemo(() => c().pictures[failed()] || '')
  const logo = () => (!picture() && failed() <= c().pictures.length ? c().logo : '')
  return (
    <view x={props.x || 0} width={c().w} height={c().h} pointerRing={props.onPointerClick ? radius() || true : undefined} onPointerClick={props.onPointerClick}>
      <view width={c().w} height={c().h} borderRadius={radius()} color={FRAME} />
      <Show when={picture()}>
        <view
          x={EDGE}
          y={EDGE}
          width={c().w - EDGE * 2}
          height={c().h - EDGE * 2}
          src={picture()}
          textureOptions={COVER}
          borderRadius={Math.max(0, radius() - EDGE)}
          linearGradient={c().live === 'tag' ? NAME_SHADE : undefined}
          onEvent={{ failed: () => setFailed(failed() + 1) }}
        />
      </Show>
      <Show when={logo()}>
        <view
          x={c().w * 0.14}
          y={c().h * 0.16}
          width={c().w * 0.72}
          height={c().h * 0.68}
          src={logo()}
          textureOptions={CONTAIN}
          onEvent={{ failed: () => setFailed(c().pictures.length + 1) }}
        />
      </Show>
      <Show when={c().live === 'program'}>
        <Line x={c().w / 2} y={c().h / 2 - 18} center size={26} weight="bold" w={c().w - 32} text={c().title} alpha={picture() || logo() ? 0 : 1} />
        <view x={EDGE} y={c().h - EDGE - 5} width={c().w - EDGE * 2} height={5} color="#ffffff2e">
          <view width={Math.max(1, (c().w - EDGE * 2) * c().progress)} height={5} color={RED} />
        </view>
        <Line y={c().h + 6} size={22} weight="bold" w={c().w} text={c().title} />
      </Show>
      <Show when={c().name}>
        <view x={22} y={c().h / 2 - 27} width={54} height={54} src={c().live === 'page' ? 'icons/home_live_tv.webp' : undefined} color={RED} alpha={c().live === 'page' ? 1 : 0} />
        <Line x={22} y={(c().h - 46 * 1.35) / 2} size={46} weight="bold" text={c().name.number} color={RED} alpha={c().name.number ? 1 : 0} />
        <text
          x={c().name.x + 4}
          y={(c().h - c().name.lines * 26) / 2 + 2}
          fontFamily={fontFor(c().name.label, 'bold')}
          fontSize={c().name.size}
          lineHeight={26}
          maxWidth={c().name.w}
          maxLines={2}
          color="#ffffffff"
        >
          {c().name.label}
        </text>
      </Show>
    </view>
  )
}
