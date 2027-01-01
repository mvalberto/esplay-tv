import $L from '../../services/i18n.js'
import { For, batch, createEffect, createMemo, on, onCleanup, onMount } from 'solid-js'
import Spinner from '../../ui/components/Spinner.jsx'
import { keyed } from '../../ui/components/library/pageKit.js'
import { reactive } from '../../state/reactive.js'
import { toast } from '../../state/store.js'
import { router } from '../../app/router.js'
import { api, getServerUrl } from '../../services/jellyfinApi.js'
import { canManageLiveTv } from '../../utils/liveTvLibrary.js'
import { getImageUrl } from '../../utils/helpers.js'
import { loadLiveTv } from '../liveTvCache.js'
import { setLineup } from './lineup.js'
import { CARD, CHIP, MUTED, RED, channelLogo, dayOf, isAiring, itemsOf, progressOf, timeRange } from './model.js'
import { COVER, Line, Logo, Pill, Progress, focusRing, pillWidth } from './pieces.jsx'

// A channel's page: Play, Record and Favorite, then what it airs in the next day. `channel` is the
// channel when the page that opened it had it, `lineup` the channels to zap through and `tagId` the
// tag they come from.
const LEFT = 120
const WIDTH = 1680
const LIST_Y = 290
const LIST_H = 1080 - LIST_Y
const ROW = 216

export default function Channel(props) {
  const server = getServerUrl()
  const st = reactive({ channel: props.channel || null, programs: null, favorite: false, zone: 'buttons', button: 0, row: 0, scroll: 0, now: Date.now() })
  let root
  let gone = false
  let lineup = props.lineup || []
  const active = () => !props.page || props.page.active()
  const setChannel = (channel) => {
    st.channel = channel
    st.favorite = !!(channel.UserData && channel.UserData.IsFavorite)
  }
  const current = createMemo(() => (st.programs || []).find((p) => isAiring(p, st.now)))
  const load = () => {
    st.now = Date.now()
    return api.getLiveTvChannelSchedule(props.params.id).then(
      (r) => !gone && (st.programs = itemsOf(r).slice().sort((a, b) => (a.StartDate || '').localeCompare(b.StartDate || ''))),
      () => !gone && (st.programs = st.programs || []),
    )
  }
  const buttons = createMemo(() => {
    let x = LEFT + 340
    const list = [{ id: 'play', label: $L('Play') }]
    if (current() && canManageLiveTv()) list.push({ id: 'record', label: current().TimerId ? $L('Cancel recording') : $L('Create recording') })
    list.push({ id: 'favorite', label: st.favorite ? $L('Remove from Favorites') : $L('Add to Favorites') })
    return list.map((b) => {
      const out = { ...b, x, w: pillWidth(b.label) }
      x += out.w + 14
      return out
    })
  })
  const play = () => {
    setLineup(lineup)
    router.to(`/player/${props.params.id}`, { live: true })
  }
  const record = async (program) => {
    if (!canManageLiveTv()) return
    try {
      if (program.TimerId) await api.cancelLiveTvTimer(program.TimerId)
      else await api.createLiveTvTimer(program.Id)
      toast(program.TimerId ? $L('Recording cancelled') : $L('Recording scheduled'))
      await load()
    } catch (e) {
      toast($L('That did not work. Try again.'))
    }
  }
  const favorite = async () => {
    try {
      await api.setFavorite(props.params.id, !st.favorite)
      st.favorite = !st.favorite
    } catch (e) {
      toast($L('That did not work. Try again.'))
    }
  }
  const enter = () => {
    if (st.zone === 'list') {
      const program = st.programs[st.row]
      if (program === current()) play()
      else record(program)
      return
    }
    const id = (buttons()[st.button] || buttons()[0]).id
    if (id === 'play') play()
    else if (id === 'record') record(current())
    else favorite()
  }
  const focusRow = (i) => {
    const last = (st.programs || []).length - 1
    if (last < 0) return
    const at = Math.max(0, Math.min(last, i))
    batch(() => {
      st.zone = 'list'
      st.row = at
      if (at * ROW < st.scroll) st.scroll = at * ROW
      else if ((at + 1) * ROW > st.scroll + LIST_H) st.scroll = (at + 1) * ROW - LIST_H
    })
  }
  const move = (dx, dy) => {
    if (st.zone === 'buttons') {
      if (dx) st.button = Math.max(0, Math.min(buttons().length - 1, st.button + dx))
      else if (dy > 0) focusRow(st.row)
    } else if (dy < 0 && st.row === 0) st.zone = 'buttons'
    else if (dy) focusRow(st.row + dy)
  }
  const handle = (fn) => () => {
    fn()
    return true
  }
  onMount(async () => {
    if (root && active()) root.setFocus()
    if (props.channel) setChannel(props.channel)
    load()
    if (props.tagId) loadLiveTv('tag:' + props.tagId, () => api.getLiveTvChannelsWithTag(props.tagId).then(itemsOf)).then((list) => (lineup = list), () => {})
    const fresh = await api.getItem(props.params.id).catch(() => null)
    if (fresh && !gone) setChannel(fresh)
  })
  createEffect(on(active, (shown) => shown && load(), { defer: true }))
  onCleanup(() => (gone = true))

  const rows = keyed(
    createMemo(() =>
      (st.programs || [])
        .map((p, i) => ({ k: p.Id, i, p }))
        .filter((r) => (r.i + 1) * ROW > st.scroll - 400 && r.i * ROW < st.scroll + LIST_H + 400),
    ),
    (r) => r.k,
  )
  const logo = () => (st.channel ? channelLogo(server, st.channel.Id, st.channel.ImageTags && st.channel.ImageTags.Primary) : '')
  const name = () => (st.channel ? st.channel.Name || '' : '')

  const Row = (p) => {
    const program = () => p.r.p
    const now = () => program() === current()
    const on = () => st.zone === 'list' && st.row === p.r.i
    const poster = () => (program().ImageTags && program().ImageTags.Primary ? getImageUrl(server, program().Id, 'Primary', { maxWidth: 300, tag: program().ImageTags.Primary }) : '')
    const facts = () =>
      [program().ProductionYear, program().OfficialRating, program().CommunityRating ? '★ ' + Number(program().CommunityRating).toFixed(1) : ''].filter(Boolean).join(' | ')
    const when = () => [dayOf(program()), timeRange(program()), facts()].filter(Boolean).join('  ·  ')
    const about = () => [(program().Genres || []).length ? '(' + program().Genres.join(', ') + ')' : '', program().Overview].filter(Boolean).join(' ')
    const hint = () => (now() || !canManageLiveTv() ? '' : program().TimerId ? $L('OK cancels the recording') : $L('OK records this program'))
    return (
      <view x={LEFT} y={p.r.i * ROW} width={WIDTH} height={ROW - 10} onPointerOver={() => focusRow(p.r.i)}>
        <view width={WIDTH} height={ROW - 10} borderRadius={12} color={CHIP} border={focusRing()} alpha={on() ? 1 : 0} />
        <view x={14} y={13} width={124} height={180} borderRadius={10} color={CARD} />
        <view alpha={poster() ? 0 : 1}>
          <Logo x={14} y={13} w={124} h={180} src={logo()} name={name()} />
        </view>
        <view x={14} y={13} width={124} height={180} borderRadius={10} src={poster()} textureOptions={COVER} alpha={poster() ? 1 : 0} />
        <Progress x={22} y={180} w={108} value={now() ? progressOf(program()) : -1} />
        <view x={164} y={27} width={14} height={14} borderRadius={7} color={RED} alpha={program().TimerId ? 1 : 0} />
        <Line x={program().TimerId ? 188 : 164} y={14} size={25} weight="bold" w={WIDTH - 210} text={[program().Name, program().EpisodeTitle].filter(Boolean).join(' · ')} />
        <Line x={164} y={52} size={19} weight={now() ? 'bold' : 'regular'} w={WIDTH - 190} text={when()} color={now() ? '#ff5a5aff' : MUTED} />
        <Line x={164} y={84} size={19} lines={3} w={WIDTH - 190} text={about()} color="#d4d4d8ff" />
        <Line x={164} y={168} size={16} w={WIDTH - 190} text={hint()} color={MUTED} alpha={on() && hint() ? 1 : 0} />
      </view>
    )
  }
  return (
    <view
      ref={root}
      width={1920}
      height={1080}
      color="#000000ff"
      onUp={handle(() => move(0, -1))}
      onDown={handle(() => move(0, 1))}
      onLeft={handle(() => move(-1, 0))}
      onRight={handle(() => move(1, 0))}
      onEnter={handle(enter)}
      onBack={handle(() => router.back())}
    >
      <view x={LEFT} y={60} width={300} height={170} borderRadius={16} color={CARD} />
      <Logo x={LEFT} y={60} w={300} h={170} src={logo()} name={name()} />
      <Line x={LEFT + 340} y={76} size={42} weight="bold" w={WIDTH - 340} text={name()} />
      <For each={buttons()}>
        {(b, i) => (
          <Pill
            x={b.x}
            y={164}
            w={b.w}
            label={b.label}
            on={b.id === 'play'}
            focused={st.zone === 'buttons' && st.button === i()}
            onPointerOver={() => {
              st.zone = 'buttons'
              st.button = i()
            }}
          />
        )}
      </For>
      <view y={LIST_Y} width={1920} height={LIST_H} clipping>
        <view y={-st.scroll} transition={{ y: { duration: 220, easing: 'ease-out' } }}>
          <For each={rows.keys()}>
            {(k) => {
              const r = rows.item(k)
              return <Row r={r()} />
            }}
          </For>
        </view>
      </view>
      <Spinner x={928} y={580} size={64} alpha={st.programs ? 0 : 1} />
      <Line x={960} y={560} center size={22} color={MUTED} text={$L('No upcoming programs for this channel.')} alpha={st.programs && !st.programs.length ? 1 : 0} />
    </view>
  )
}
