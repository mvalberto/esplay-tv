import $L from '../../services/i18n.js'
import { For, batch, createMemo, onMount } from 'solid-js'
import { reactive } from '../../state/reactive.js'
import { router } from '../../app/router.js'
import { hex } from '../../ui/color.js'
import { CHIP, EDGE, MUTED, RED } from '../livetv/model.js'
import { Line, Pill, focusRing, pillWidth } from '../livetv/pieces.jsx'
import { REPORT_CATEGORIES, errorText, reportItem } from './api.js'
import { textField } from './field.jsx'

// Tells the panel about a problem with the movie, series or episode in `item`.
const W = 1100
const X = (1920 - W) / 2
const HALF = (W - 20) / 2

const categoryText = (id) =>
  ({
    audio: [$L('Audio'), $L('No sound, out of sync, wrong language')],
    imagen: [$L('Picture'), $L('Wrong artwork or video, cuts')],
    subtitulos: [$L('Subtitles'), $L('Missing, out of sync, wrong language')],
    calidad: [$L('Quality'), $L('Looks bad, stutters')],
  })[id]

const titleOf = (item) => {
  if (!item) return ''
  if (item.Type === 'Episode') {
    const number = (n) => (n === undefined || n === null ? '?' : n)
    return `${item.SeriesName ? item.SeriesName + ' · ' : ''}T${number(item.ParentIndexNumber)}E${number(item.IndexNumber)} ${item.Name || ''}`
  }
  return (item.Name || '') + (item.ProductionYear ? ` (${item.ProductionYear})` : '')
}

export default function Report(props) {
  const st = reactive({ focus: 0, category: '', note: '', typing: false, sending: false, done: false, message: '' })
  let root
  let own
  const active = () => !props.page || props.page.active()
  // Focus stops: 0 to 3 the categories, 4 the note, 5 Cancel and 6 Send. Once sent only Close is left.
  const field = textField({
    purpose: 'text',
    value: () => st.note,
    onText: (text) => (st.note = text.slice(0, 300)),
    onDone: (submitted) => {
      st.typing = false
      own.setFocus()
      if (submitted) st.focus = st.category ? 6 : 0
    },
  })
  const buttons = createMemo(() => {
    const cancel = st.done ? $L('Close') : $L('Cancel')
    const send = st.sending ? $L('Sending...') : $L('Send')
    const right = W - pillWidth(send)
    if (st.done) return [{ at: 5, label: cancel, x: W - pillWidth(cancel), w: pillWidth(cancel) }]
    return [
      { at: 5, label: cancel, x: right - 14 - pillWidth(cancel), w: pillWidth(cancel) },
      { at: 6, label: send, x: right, w: pillWidth(send), on: true, disabled: !st.category || st.sending },
    ]
  })
  const send = async () => {
    if (!st.category || st.sending) return
    st.sending = true
    st.message = ''
    try {
      await reportItem(props.params.id, st.category, st.note.trim())
      batch(() => {
        st.done = true
        st.focus = 5
        st.message = $L('Thanks. We will look into it; you can follow it in Requests.')
      })
    } catch (e) {
      st.message = errorText(e)
    }
    st.sending = false
  }
  const enter = () => {
    if (st.focus < 4) {
      st.category = REPORT_CATEGORIES[st.focus]
      st.focus = 4
    } else if (st.focus === 4) {
      st.typing = true
      field.open()
    } else if (st.focus === 5) router.back()
    else send()
  }
  const move = (dx, dy) => {
    if (st.done) return
    const f = st.focus
    if (f < 4) {
      if (dx) st.focus = dx > 0 ? f | 1 : f & ~1
      else if (dy > 0) st.focus = f < 2 ? f + 2 : 4
      else if (f > 1) st.focus = f - 2
    } else if (f === 4) {
      if (dy < 0) st.focus = 2
      else if (dy > 0) st.focus = st.category ? 6 : 5
    } else if (dy < 0) st.focus = 4
    else if (dx) st.focus = dx > 0 ? 6 : 5
  }
  const handle = (fn) => () => {
    fn()
    return true
  }
  onMount(() => root && active() && root.setFocus())
  return (
    <view
      ref={root}
      width={1920}
      height={1080}
      color="#000000ff"
      forwardFocus={() => {
        ;(field.holder() || own).setFocus()
        return true
      }}
      onUp={handle(() => move(0, -1))}
      onDown={handle(() => move(0, 1))}
      onLeft={handle(() => move(-1, 0))}
      onRight={handle(() => move(1, 0))}
      onEnter={handle(enter)}
      onBack={handle(() => router.back())}
    >
      <view ref={own} width={1} height={1} />
      <view x={X} y={st.typing ? -170 : 130}>
        <Line size={42} weight="bold" text={$L('Report a problem')} />
        <Line y={62} size={24} w={W} color={MUTED} text={titleOf(props.item)} />
        <view alpha={st.done ? 0 : 1}>
          <Line y={130} size={26} weight="bold" text={$L('What is wrong?')} />
          <For each={REPORT_CATEGORIES}>
            {(id, i) => (
              <view x={(i() % 2) * (HALF + 20)} y={180 + Math.floor(i() / 2) * 130} width={HALF} height={110} onPointerOver={() => (st.focus = i())}>
                <view width={HALF} height={110} borderRadius={14} color={st.category === id ? '#3b0a0aff' : CHIP} border={{ width: 2, color: hex(st.category === id ? RED : EDGE) }} />
                <view width={HALF} height={110} borderRadius={14} color="#00000000" border={focusRing()} alpha={st.focus === i() ? 1 : 0} />
                <Line x={24} y={20} size={25} weight="bold" text={categoryText(id)[0]} />
                <Line x={24} y={60} size={19} w={HALF - 48} color={MUTED} text={categoryText(id)[1]} />
              </view>
            )}
          </For>
          <field.Field x={0} y={450} w={W} placeholder={$L('Details (optional)')} focused={st.focus === 4} editing={st.typing} onPointerOver={() => (st.focus = 4)} />
          <Line y={580} size={19} color={MUTED} text={$L('You can send 5 reports a day')} />
        </view>
        <For each={buttons()}>
          {(b) => <Pill x={b.x} y={566} w={b.w} label={b.label} on={b.on} disabled={b.disabled} focused={st.focus === b.at} onPointerOver={() => (st.focus = b.at)} />}
        </For>
        <Line y={st.done ? 180 : 650} size={24} lines={2} w={W} color={st.done ? '#4ade80ff' : '#ff6b6bff'} text={st.message} alpha={st.message ? 1 : 0} />
      </view>
      <field.Board />
    </view>
  )
}
