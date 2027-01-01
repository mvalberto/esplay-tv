// EsPlay's media bar: the slide's picture on the right fading into the page behind its text, with no
// buttons. Left and Right change the title, OK opens it, and a mark per title shows which one is up
// and how long it has left. Its trailer plays behind the same shades, and the text steps back to the
// title and the marks. ui/components/home/bars.js mounts it as the 'moonfin' style, EsPlay's only one.
import $L from '../services/i18n.js'
import { For, Index, createEffect, createMemo, createSignal, onCleanup, untrack } from 'solid-js'
import { createBarContext } from '../ui/components/home/barContext.js'
import { createSlideshow } from '../ui/components/home/slideshow.js'
import { TITLE_SHADOW, backdropOf, breakable, logoOf, metaParts } from '../ui/components/home/barKit.js'
import { carouselIntervalMs } from '../utils/carouselTiming.js'
import { fontFor } from '../ui/text.js'
import { theme, navOnLeft } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import { tx } from '../ui/fx.js'
import * as settings from '../state/settings.js'
import { shell } from '../state/shell/shellState.js'
import { pointerFocus } from '../app/pointer.js'

const RED = '#e71414'
const ART_X = 576
const ART_W = 1920 - ART_X
const TEXT_W = 820
const LOGO_W = 620
const LOGO_H = 200
const MARK = 20
const MARK_ON = 64
const NEW_FOR_DAYS = 30
const EMPTY = {}
const COVER = { resizeMode: { type: 'cover' } }
// Where each shade's strips meet and how opaque the page's color is there, from the left or from the bottom.
const SHADE_ART = [[0, 'ff'], [0.1, 'ff'], [0.28, 'a6'], [0.46, '40'], [0.62, '00']]
const SHADE_VIDEO = [[0, 'ff'], [0.22, 'c0'], [0.42, '40'], [0.6, '00']]
const SHADE_BOTTOM = [[0, 'ff'], [0.06, 'ff'], [0.28, '80'], [0.55, '00']]
const MOVE = { duration: 400, easing: 'ease' }

const isRecent = (it) => {
  const added = it.DateCreated ? Date.parse(it.DateCreated) : NaN
  return !isNaN(added) && Date.now() - added < NEW_FOR_DAYS * 24 * 60 * 60 * 1000
}
const kindOf = (it) => (it.Type === 'Movie' ? $L('Movie') : it.Type === 'Series' ? $L('Series') : '')
const detailsOf = (it) => {
  const parts = metaParts(it).map((p) => p.text)
  if (it.CommunityRating) parts.splice(Math.min(parts.length, 2), 0, `★ ${Number(it.CommunityRating).toFixed(1)}`)
  return parts.join(' · ')
}

export default function FeaturedBar(props) {
  const { bar, active } = createBarContext(props)
  const { cur, count, focused, go, onFocusChanged, onLeft, onEnter, onEnterRelease, trailer } = createSlideshow(bar, props, {
    trailer: { hidesChrome: true },
    labels: false,
    moved: (it) => slideChanged(it),
  })
  const [backdrop, setBackdrop] = createSignal('')
  const [pending, setPending] = createSignal('')
  const [logoNat, setLogoNat] = createSignal({ src: '', w: 1, h: 1 })
  const [brokenLogo, setBrokenLogo] = createSignal('')
  const [titleH, setTitleH] = createSignal(96)
  const [overviewH, setOverviewH] = createSignal(0)
  const [badgeW, setBadgeW] = createSignal(0)
  const [filled, setFilled] = createSignal(MARK_ON)

  const item = createMemo(() => (props.items || [])[cur()] || EMPTY)
  const x = () => (navOnLeft(settings.all()) ? 110 : 60)
  const logoSrc = createMemo(() => (item().Id && item().Id !== brokenLogo() ? logoOf(item()) : ''))
  const logoShown = () => !!logoSrc() && logoNat().src === logoSrc()
  const title = () => (logoSrc() ? '' : item().Name || '')
  const details = createMemo(() => detailsOf(item()))
  const overview = createMemo(() => (settings.get('hideHomeMediaDescription') === true ? '' : String(item().Overview || '').trim()))

  // The column stands on the marks, so it's placed from the bottom up.
  const marksY = () => 1080 - (props.rowPeek || 0) - 76
  const overviewY = () => marksY() - 34 - (overview() && !active() ? overviewH() : 0)
  const detailsY = () => overviewY() - (overview() && !active() ? 18 : 0) - 36
  const headY = () => detailsY() - 20 - (logoSrc() ? logoNat().h : titleH())
  const badgesY = () => headY() - 54

  // The old picture stays up until the next one has loaded.
  const slideChanged = (it) => {
    if (!it) return
    const src = backdropOf(it, { maxWidth: 1920, quality: 85 })
    setPending(src === untrack(backdrop) ? '' : src)
  }
  const pendingLoaded = () => pending() && setBackdrop(pending())

  // The lit mark fills up over the title's turn, a pixel at a time so the page isn't redrawn on every frame.
  createEffect(() => {
    cur()
    const s = settings.all()
    const ms = carouselIntervalMs(s.autoAdvance, s.autoAdvanceInterval, s.carouselSpeed)
    if (!focused() || bar.trailerHolding || ms <= 0 || count() < 2) return setFilled(MARK_ON)
    let px = 0
    setFilled(0)
    const timer = setInterval(() => {
      if (!shell.saver && px < MARK_ON) setFilled(++px)
    }, ms / MARK_ON)
    onCleanup(() => clearInterval(timer))
  })

  const marks = createMemo(() => {
    const out = []
    let at = 0
    for (let i = 0; i < count(); i++) {
      const on = i === cur()
      out.push({ x: at, w: on ? MARK_ON : MARK, on })
      at += (on ? MARK_ON : MARK) + 8
    }
    return out
  })
  const bg = (alpha) => hex(theme().background.slice(0, 7) + alpha)
  // Plain quads with their ends colored, which cost an old TV less than a gradient shader.
  const Shade = (p) => (
    <view alpha={p.alpha}>
      <For each={p.stops.slice(1)}>
        {([at, to], i) => {
          const [from, was] = p.stops[i()]
          return p.up ? (
            <view y={1080 * (1 - at)} width={1920} height={1080 * (at - from)} colorTop={bg(to)} colorBottom={bg(was)} />
          ) : (
            <view x={p.x + p.w * from} width={p.w * (at - from)} height={1080} colorLeft={bg(was)} colorRight={bg(to)} />
          )
        }}
      </For>
    </view>
  )
  const moveY = () => tx({ y: MOVE, alpha: MOVE })
  const Text = (p) => (
    <text fontFamily={fontFor(p.text, p.weight)} lineHeight={p.size * 1.35} fontSize={p.size} maxWidth={TEXT_W} maxLines={1} color={p.color} {...p}>
      {breakable(p.text)}
    </text>
  )

  return (
    <view
      ref={(n) => {
        bar.root = n
        n.trailer = trailer
        if (props.ref) props.ref(n)
      }}
      width={1920}
      height={1080}
      alpha={props.alpha === undefined ? 1 : props.alpha}
      onFocusChanged={onFocusChanged}
      pointerItems={() => [{ x: 0, y: 0, w: 1920, h: 1080 - (props.rowPeek || 0) }]}
      onPointerItemClick={() => {
        pointerFocus(bar.root)
        return true
      }}
      onLeft={onLeft}
      onRight={() => {
        go(1)
        return true
      }}
      onEnter={onEnter}
      onEnterRelease={onEnterRelease}
    >
      <view width={1920} height={1080} color={bg('ff')} transition={tx({ alpha: MOVE })} alpha={active() ? 0 : 1}>
        <view x={ART_X} width={ART_W} height={1080} src={backdrop() || undefined} textureOptions={COVER} alpha={backdrop() ? 1 : 0.001} />
      </view>
      <view width={1} height={1} alpha={0.001} src={pending()} onEvent={{ loaded: pendingLoaded, failed: pendingLoaded }} />
      <Shade x={ART_X} w={ART_W} stops={SHADE_ART} alpha={active() ? 0 : 1} />
      <Shade x={0} w={1920} stops={SHADE_VIDEO} alpha={active() ? 1 : 0} />
      <Shade up stops={SHADE_BOTTOM} alpha={1} />

      <view x={x()} y={badgesY()} transition={moveY()} alpha={active() ? 0 : 1}>
        <view width={badgeW() + 24} height={36} borderRadius={6} color={hex(RED)} alpha={isRecent(item()) ? 1 : 0.001}>
          <text x={12} y={6} fontFamily={fontFor($L('NEW'), 'bold')} fontSize={18} lineHeight={24} letterSpacing={1.4} color="#ffffffff" onEvent={{ loaded: (_, e) => e && e.dimensions && setBadgeW(e.dimensions.w) }}>
            {$L('NEW')}
          </text>
        </view>
        <Text x={isRecent(item()) ? badgeW() + 38 : 0} y={3} text={kindOf(item())} size={22} color="#c4c4caff" />
      </view>

      <view
        x={x()}
        y={headY()}
        transition={moveY()}
        width={logoNat().w}
        height={logoNat().h}
        src={logoSrc() || undefined}
        alpha={logoShown() ? 1 : 0.001}
        onEvent={{
          loaded: (_, e) => {
            const d = e && e.dimensions
            if (!d || !d.w || !d.h) return
            const s = Math.min(1, LOGO_W / d.w, LOGO_H / d.h)
            setLogoNat({ src: untrack(logoSrc), w: d.w * s, h: d.h * s })
          },
          failed: () => setBrokenLogo(untrack(item).Id),
        }}
      />
      <text
        x={x()}
        y={headY()}
        transition={moveY()}
        fontFamily={fontFor(title(), 'bold')}
        fontSize={84}
        lineHeight={90}
        maxWidth={TEXT_W}
        maxLines={2}
        color="#ffffffff"
        textShadow={TITLE_SHADOW}
        onEvent={{ loaded: (_, e) => e && e.dimensions && e.dimensions.h && setTitleH(e.dimensions.h) }}
      >
        {breakable(title())}
      </text>
      <Text x={x()} y={detailsY()} transition={moveY()} text={details()} size={26} color="#c4c4caff" />
      <text
        x={x()}
        y={marksY() - 34 - overviewH()}
        transition={moveY()}
        alpha={active() ? 0 : 1}
        fontFamily={fontFor(overview())}
        fontSize={25}
        lineHeight={36}
        maxWidth={780}
        maxLines={3}
        color="#a8a8b0ff"
        onEvent={{ loaded: (_, e) => e && e.dimensions && e.dimensions.h && setOverviewH(e.dimensions.h) }}
      >
        {breakable(overview())}
      </text>

      <view x={x()} y={marksY()} alpha={count() > 1 ? 1 : 0}>
        {/* In a view of their own, or they would be drawn over the red. */}
        <view><Index each={marks()}>{(m) => <view x={m().x} width={m().w} height={6} borderRadius={3} color="#ffffff47" />}</Index></view>
        <view x={cur() * (MARK + 8)} width={Math.max(1, filled())} height={6} borderRadius={3} color={hex(RED)} />
        <Text x={count() * (MARK + 8) + MARK_ON - MARK + 14} y={-11} text={`${cur() + 1} / ${count()}`} size={20} color="#8a8a92ff" />
      </view>
    </view>
  )
}
