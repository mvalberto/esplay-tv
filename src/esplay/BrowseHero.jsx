// EsPlay: the top of Home while the rows have focus. The title under the remote shows its picture on
// the right, fading into the page behind its text, and its preview plays there instead of inside the
// card: Home clears heroFrame() and hides the picture while `playing`. A program airing now shows its
// channel and how long it has left.
import $L from '../services/i18n.js'
import { Show, createEffect, createMemo, createSignal, on } from 'solid-js'
import Shade, { SHADE_ART, SHADE_BOTTOM } from './Shade.jsx'
import { Line } from './livetv/pieces.jsx'
import { channelLogo, progressOf, timeRange } from './livetv/model.js'
import { wrapLines } from '../ui/components/details/measure.js'
import { fontFor, textWidth } from '../ui/text.js'
import { tx } from '../ui/fx.js'
import { getServerUrl } from '../services/jellyfinApi.js'
import { formatDuration, getBackdropId, getBackdropTag, getImageUrl, getLogoUrl } from '../utils/helpers.js'
import { isLiveTvProgram } from '../utils/liveTvLibrary.js'
import { seasonEpisodeCode } from '../utils/episodeLabel.js'

export const HERO_H = 400
const ART = 0.66
const BOTTOM = HERO_H - 26
const LOGO_W = 460
const LOGO_H = 130
const TITLE = { size: 56, line: 59 }
const OVERVIEW = { size: 22, line: 31 }
const COVER = { resizeMode: { type: 'cover' } }
const CONTAIN = { resizeMode: { type: 'contain' } }
const FADE = { alpha: { duration: 300, easing: 'ease' } }
const RED = '#e71414ff'

// Where the picture and the preview go, in screen pixels. It starts where the rows do.
export const heroFrame = (left) => {
  const w = Math.round((1920 - (left ? 50 : 0)) * ART)
  return { x: 1920 - w, y: 0, w, h: HERO_H, r: 0 }
}

const serverOf = (it) => it._serverUrl || getServerUrl()
const ownImage = (it, types, maxWidth) => {
  const type = types.find((name) => it.ImageTags && it.ImageTags[name])
  return type ? getImageUrl(serverOf(it), it.Id, type, { tag: it.ImageTags[type], maxWidth, quality: 80 }) : ''
}
const pictureOf = (item) => {
  const it = (item.Type === 'Genre' && item._representative) || item
  if (it._externalBackdropUrl) return it._externalBackdropUrl
  // A channel tag's picture is its wide one.
  const id = it.esplayTagId || isLiveTvProgram(it) ? '' : getBackdropId(it)
  if (id) return getImageUrl(serverOf(it), id, 'Backdrop', { maxWidth: 1280, quality: 80, tag: getBackdropTag(it) })
  return ownImage(it, ['Thumb', 'Primary'], 1280)
}
const logoOf = (it) => it.LogoUrl || getLogoUrl(serverOf(it), it, { maxWidth: 600 }) || ''

const detailsOf = (it) => {
  const parts = []
  if (it.Type === 'Episode') parts.push([seasonEpisodeCode(it), it.Name].filter(Boolean).join(' · '))
  if (it.ProductionYear) parts.push(String(it.ProductionYear))
  if (it.OfficialRating) parts.push(it.OfficialRating)
  if (it.CommunityRating) parts.push(`★ ${Number(it.CommunityRating).toFixed(1)}`)
  const runtime = it.RunTimeTicks && it.Type !== 'Series' ? formatDuration(it.RunTimeTicks) : ''
  if (runtime && runtime !== '0m') parts.push(runtime)
  if (it.Genres && it.Genres.length) parts.push(it.Genres.slice(0, 3).join(', '))
  return parts.filter(Boolean).join(' · ')
}
const airingOf = (it) => {
  const left = Math.round((new Date(it.EndDate) - Date.now()) / 60000)
  return [timeRange(it), left >= 0 ? $L('{minutes} min left').replace('{minutes}', left) : ''].filter(Boolean).join(' · ')
}

export default function BrowseHero(props) {
  const [loaded, setLoaded] = createSignal('')
  const [logoNat, setLogoNat] = createSignal({ src: '', w: 1, h: 1 })
  const [brokenLogo, setBrokenLogo] = createSignal('')
  const frame = () => heroFrame(props.left)
  const x = () => (props.left ? 110 : 60)
  const textW = () => Math.round((1920 - (props.left ? 50 : 0)) * 0.46)

  const m = createMemo(() => {
    const it = props.item
    if (!it) return null
    const live = isLiveTvProgram(it)
    const logo = live ? '' : logoOf(it)
    const title = (it.Type === 'Episode' && it.SeriesName) || it.Name || ''
    const overview = String(it.Overview || '').trim()
    const picture = pictureOf(it)
    return {
      live,
      title,
      logo: logo && logo !== brokenLogo() ? logo : '',
      titleH: wrapLines(title, TITLE.size, 'bold', textW(), 2).length * TITLE.line,
      details: live ? airingOf(it) : detailsOf(it),
      progress: live ? progressOf(it) : 0,
      overview,
      overviewH: overview ? wrapLines(overview, OVERVIEW.size, 'regular', textW(), live ? 2 : 3).length * OVERVIEW.line : 0,
      picture,
      channel: live ? it.ChannelName || '' : '',
      channelLogo: live && !picture ? channelLogo(serverOf(it), it.ChannelId, it.ChannelPrimaryImageTag) : '',
    }
  })
  const picture = createMemo(() => (m() && m().picture) || '')
  createEffect(on(picture, () => setLoaded(''), { defer: true }))

  // The column stands on the hero's bottom edge, so it's placed from there up.
  const overviewY = () => BOTTOM - m().overviewH
  const barY = () => overviewY() - (m().overviewH ? 14 : 0) - 8
  const detailsY = () => (m().live ? barY() : overviewY()) - (m().live || m().overviewH ? 14 : 0) - 33
  const headBottom = () => (m().details ? detailsY() - 14 : overviewY() - (m().overviewH ? 14 : 0))
  const logoShown = () => !!m().logo && logoNat().src === m().logo
  const channelW = () => Math.min(420, textWidth(m().channel, 22, 'bold') + 32)
  const liveW = () => textWidth($L('LIVE'), 18, 'bold') + 26

  return (
    <view width={1920} height={HERO_H} clipping alpha={props.visible ? 1 : 0}>
      <view
        x={frame().x}
        width={frame().w}
        height={HERO_H}
        src={picture() || undefined}
        textureOptions={COVER}
        alpha={picture() && loaded() === picture() && !props.playing ? 1 : 0.001}
        transition={tx(FADE)}
        onEvent={{ loaded: () => setLoaded(picture()) }}
      />
      <Shade x={frame().x} w={frame().w} h={HERO_H} color={props.color} stops={SHADE_ART} />
      <Shade x={frame().x} w={frame().w} h={HERO_H} color={props.color} stops={SHADE_BOTTOM} up />
      <view>
        <Show when={m()}>
          <view
            x={1920 - 0.36 * 1870}
            y={HERO_H * 0.22}
            width={0.26 * 1870}
            height={HERO_H * 0.56}
            src={m().channelLogo || undefined}
            textureOptions={CONTAIN}
            alpha={m().channelLogo ? 1 : 0.001}
          />
          <view
            x={x()}
            y={headBottom() - logoNat().h}
            width={logoNat().w}
            height={logoNat().h}
            src={m().logo || undefined}
            alpha={logoShown() ? 1 : 0.001}
            onEvent={{
              loaded: (_, e) => {
                const d = e && e.dimensions
                if (!d || !d.w || !d.h || !m()) return
                const s = Math.min(1, LOGO_W / d.w, LOGO_H / d.h)
                setLogoNat({ src: m().logo, w: d.w * s, h: d.h * s })
              },
              failed: () => m() && setBrokenLogo(m().logo),
            }}
          />
          <text
            x={x()}
            y={headBottom() - m().titleH}
            fontFamily={fontFor(m().title, 'bold')}
            fontSize={TITLE.size}
            lineHeight={TITLE.line}
            maxWidth={textW()}
            maxLines={2}
            color="#ffffffff"
            alpha={m().logo ? 0.001 : 1}
          >
            {m().title || ' '}
          </text>
          <view x={x()} y={headBottom() - m().titleH - 58} alpha={m().live ? 1 : 0}>
            <view width={channelW()} height={42} borderRadius={8} color="#26262bff" alpha={m().channel ? 1 : 0}>
              <Line x={16} y={5} size={22} weight="bold" w={channelW() - 32} text={m().channel} />
            </view>
            <view x={m().channel ? channelW() + 12 : 0} y={3} width={liveW()} height={36} borderRadius={7} color={RED}>
              <Line x={12} y={5} size={18} weight="bold" w={liveW()} text={$L('LIVE')} />
            </view>
          </view>
          <Line x={x()} y={detailsY()} size={24} w={textW()} text={m().details} color="#c4c4caff" />
          <view x={x()} y={barY()} width={520} height={8} borderRadius={4} color="#ffffff2e" alpha={m().live ? 1 : 0}>
            <view width={Math.max(1, 520 * m().progress)} height={8} borderRadius={4} color={RED} />
          </view>
          <text
            x={x()}
            y={overviewY()}
            fontFamily={fontFor(m().overview)}
            fontSize={OVERVIEW.size}
            lineHeight={OVERVIEW.line}
            maxWidth={textW()}
            maxLines={m().live ? 2 : 3}
            color="#a8a8b0ff"
          >
            {m().overview || ' '}
          </text>
        </Show>
      </view>
    </view>
  )
}
