import $L from '../../services/i18n.js'
import { createEffect, createSignal, on } from 'solid-js'
import { cssShift, fontFor, normalShift, textWidth, uiFont } from '../../ui/text.js'
import { theme } from '../../ui/theme.js'
import { hex } from '../../ui/color.js'
import { CARD, CHIP, EDGE, MUTED, RED, tagParts } from './model.js'

export const COVER = { resizeMode: { type: 'cover' } }
const CONTAIN = { resizeMode: { type: 'contain' } }
export const focusRing = () => ({ width: 4, color: hex(theme().focus) })

// Text on one line, cut with an ellipsis at `w`.
export const Line = (p) => (
  <text
    x={p.x || 0}
    y={(p.y || 0) + cssShift(p.size)}
    mountX={p.center ? 0.5 : 0}
    fontFamily={fontFor(p.text || '', p.weight)}
    fontSize={p.size}
    lineHeight={p.size * 1.35}
    maxWidth={p.w}
    maxLines={p.lines || 1}
    color={p.color || '#ffffffff'}
    alpha={p.alpha === undefined ? 1 : p.alpha}
  >
    {p.text || ' '}
  </text>
)

// A picture fitted in a box, or the name when there is none or it fails to load.
export const Logo = (p) => {
  const [failed, setFailed] = createSignal(false)
  createEffect(on(() => p.src, () => setFailed(false), { defer: true }))
  const shown = () => !!p.src && !failed()
  return (
    <view x={p.x || 0} y={p.y || 0} width={p.w} height={p.h}>
      <view
        x={p.w * 0.1}
        y={p.h * 0.15}
        width={p.w * 0.8}
        height={p.h * 0.7}
        src={shown() ? p.src : ''}
        textureOptions={CONTAIN}
        alpha={shown() ? 1 : 0}
        onEvent={{ failed: () => setFailed(true) }}
      />
      <Line x={p.w / 2} y={p.h / 2 - 16} center size={22} weight="bold" w={p.w - 24} text={(p.name || '').toUpperCase()} alpha={shown() ? 0 : 1} />
    </view>
  )
}

export const Progress = (p) => (
  <view x={p.x || 0} y={p.y} width={p.w} height={5} color={EDGE} alpha={p.value >= 0 ? 1 : 0}>
    <view width={Math.max(1, p.w * Math.max(0, p.value))} height={5} color={RED} />
  </view>
)

// A channel, or a program airing now when the card has a poster's height. `c` is a model.js card.
export const Card = (p) => {
  const poster = () => !!p.c.poster
  return (
    <view x={p.x} y={p.y} width={p.w} height={p.h + 64} onPointerOver={p.onPointerOver}>
      <view width={p.w} height={p.h} borderRadius={14} color={CARD} />
      <view width={p.w} height={p.h} borderRadius={14} src={p.c.poster} textureOptions={COVER} alpha={poster() ? 1 : 0} />
      <view alpha={poster() ? 0 : 1}>
        <Logo w={p.w} h={p.h} src={p.c.logo} name={p.c.name} />
      </view>
      <view x={10} y={10} width={textWidth($L('LIVE'), 15, 'bold') + 18} height={26} borderRadius={6} color={RED} alpha={p.c.live ? 1 : 0}>
        <text x={9} y={3 + normalShift(15)} fontFamily={uiFont('bold')} fontSize={15} lineHeight={1}>
          {$L('LIVE')}
        </text>
      </view>
      <Progress x={12} y={p.h - 14} w={p.w - 24} value={p.c.progress} />
      <view width={p.w} height={p.h} borderRadius={14} color="#00000000" border={focusRing()} alpha={p.focused ? 1 : 0} />
      <Line y={p.h + 8} size={20} weight="bold" w={p.w} text={p.c.title} />
      <Line y={p.h + 36} size={17} w={p.w} text={p.c.sub} color={MUTED} />
    </view>
  )
}

// A tag's name with its number in red.
export const TagName = (p) => {
  const parts = () => tagParts(p.name)
  const numberW = () => (parts().number ? textWidth(parts().number + ' ', p.size, 'bold') + p.size * 0.2 : 0)
  return (
    <view x={p.x} y={p.y}>
      <Line size={p.size} weight="bold" text={parts().number} color={p.on ? '#b80f0fff' : RED} alpha={parts().number ? 1 : 0} />
      <Line x={numberW()} size={p.size} weight="bold" w={p.w - numberW()} text={parts().label} color={p.on ? '#000000ff' : '#ffffffff'} />
    </view>
  )
}
export const tagNameWidth = (name, size) => {
  const parts = tagParts(name)
  return textWidth(parts.label, size, 'bold') + (parts.number ? textWidth(parts.number + ' ', size, 'bold') + size * 0.2 : 0)
}

export const PILL_H = 50
export const pillWidth = (label) => Math.round(textWidth(label, 22, 'bold') + 50)
// A pill button: `on` is the chosen tab, `primary` the main action.
export const Pill = (p) => (
  <view x={p.x} y={p.y} width={p.w} height={PILL_H} onPointerOver={p.onPointerOver} alpha={p.disabled ? 0.4 : 1}>
    <view width={p.w} height={PILL_H} borderRadius={25} color={p.on ? '#ffffffff' : CHIP} border={{ width: 2, color: hex(p.on ? '#ffffffff' : EDGE) }} />
    <view width={p.w} height={PILL_H} borderRadius={25} color="#00000000" border={{ width: 4, color: hex(p.on ? RED : theme().focus) }} alpha={p.focused ? 1 : 0} />
    <text x={p.w / 2} y={14 + normalShift(22)} mountX={0.5} fontFamily={fontFor(p.label, 'bold')} fontSize={22} lineHeight={1} color={p.on ? '#101010ff' : '#ffffffff'}>
      {p.label}
    </text>
  </view>
)
