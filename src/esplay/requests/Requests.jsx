import $L from '../../services/i18n.js'
import { For, Show, batch, createEffect, createMemo, on, onCleanup, onMount } from 'solid-js'
import Spinner from '../../ui/components/Spinner.jsx'
import { keyed } from '../../ui/components/library/pageKit.js'
import { reactive } from '../../state/reactive.js'
import { getStore } from '../../state/store.js'
import { router } from '../../app/router.js'
import { textWidth } from '../../ui/text.js'
import { CARD, CHIP, MUTED, RED } from '../livetv/model.js'
import { COVER, Line, Pill, focusRing, pillWidth } from '../livetv/pieces.jsx'
import { errorText, getTitle, myRequests, requestTitle, searchTitles } from './api.js'
import { textField } from './field.jsx'

// EsPlay requests: look a title up on TMDB, ask for it (or join someone else's request), and follow
// your requests and reports. The panel keeps them.
const LEFT = 90
const WIDTH = 1740
const COLUMNS = 7
const CELL_W = 228
const CELL_GAP = 24
const POSTER_H = 342
const CELL_H = POSTER_H + 76 + 24
const LIST_Y = 292
const MINE_Y = 190
const MINE_H = 142
const GREEN = '#15803dff'
const GREY = '#3f3f46ff'

const status = (id) =>
  ({
    en_curso: { label: $L('In progress'), color: '#1d4ed8ff' },
    hecha: { label: $L('Fulfilled'), color: GREEN },
    rechazada: { label: $L('Rejected'), color: '#b91c1cff' },
  })[id] || { label: $L('Pending'), color: GREY }
const kindText = (type) => (type === 'tv' ? $L('Series') : $L('Movie'))
const interested = (n) => (n === 1 ? $L('1 interested') : $L('{n} interested').replace('{n}', n))
const badgeW = (text) => Math.round(textWidth(text, 16, 'bold') + 22)

const Badge = (p) => (
  <view x={p.right ? p.x - badgeW(p.text) : p.x} y={p.y} width={badgeW(p.text)} height={30} borderRadius={7} color={p.color} alpha={p.text ? 1 : 0}>
    <Line x={11} y={4} size={16} weight="bold" text={p.text} />
  </view>
)
const Poster = (p) => (
  <view x={p.x || 0} y={p.y || 0} width={p.w} height={p.h}>
    <view width={p.w} height={p.h} borderRadius={12} color={CARD} />
    <Line x={p.w / 2} y={p.h / 2 - 30} center size={20} lines={3} w={p.w - 20} text={p.title} color={MUTED} alpha={p.src ? 0 : 1} />
    <view width={p.w} height={p.h} borderRadius={12} src={p.src || ''} textureOptions={COVER} alpha={p.src ? 1 : 0} />
  </view>
)

export default function Requests(props) {
  const st = reactive({
    tab: 'search', zone: 'field', tabCur: 0, query: '', typing: false, results: null, searching: false, error: '',
    remaining: null, max: 2, cell: 0, scroll: 0, mine: null, row: 0, mineScroll: 0, detail: null, button: 0,
  })
  const my = { timer: null, seq: 0, gone: false }
  let root
  let own
  const active = () => !props.page || props.page.active()

  const quotaFrom = (data) => {
    if (data.remaining !== undefined) st.remaining = data.remaining
    if (data.max) st.max = data.max
  }
  const quota = () => (st.remaining === null ? '' : $L('You have {n} of {max} requests left this week').replace('{n}', st.remaining).replace('{max}', st.max))

  // Typing searches after a short pause.
  const search = async () => {
    const q = st.query.trim()
    const seq = ++my.seq
    st.searching = true
    try {
      const data = await searchTitles(q)
      if (seq !== my.seq || my.gone) return
      batch(() => {
        st.results = data.results || []
        st.cell = 0
        st.scroll = 0
        st.error = ''
        quotaFrom(data)
      })
    } catch (e) {
      if (seq === my.seq) st.error = errorText(e)
    }
    if (seq === my.seq) st.searching = false
  }
  const onText = (text) => {
    if (text === st.query) return
    st.query = text
    clearTimeout(my.timer)
    my.seq++
    if (text.trim().length < 2) {
      batch(() => {
        st.results = null
        st.searching = false
      })
    } else my.timer = setTimeout(search, 600)
  }
  const field = textField({
    purpose: 'search',
    value: () => st.query,
    onText,
    onDone: (submitted, key) => {
      st.typing = false
      own.setFocus()
      if ((submitted || key === 'down') && st.results && st.results.length) focusCell(0)
    },
  })

  const loadMine = async () => {
    try {
      const data = await myRequests()
      if (my.gone) return
      batch(() => {
        st.mine = data.items || []
        st.row = Math.min(st.row, Math.max(0, st.mine.length - 1))
        st.error = ''
        quotaFrom(data)
      })
    } catch (e) {
      batch(() => {
        st.mine = []
        st.error = errorText(e)
      })
    }
  }
  const openTab = (id) => {
    if (id === st.tab) return
    batch(() => {
      st.tab = id
      st.error = ''
    })
    if (id === 'mine') loadMine()
  }

  // A title's sheet over the page.
  const openTitle = async (item) => {
    batch(() => {
      st.detail = { item, loading: true }
      st.button = 0
    })
    try {
      const data = await getTitle(item.media_type, item.id)
      if (!st.detail || st.detail.item.id !== item.id) return
      batch(() => {
        st.detail = { item: data.item || item, data }
        quotaFrom(data)
      })
    } catch (e) {
      if (st.detail) st.detail = { item, message: errorText(e) }
    }
  }
  const submit = async (acceptRisk) => {
    const d = st.detail
    if (!d || d.sending) return
    st.detail = { ...d, sending: true, message: '' }
    try {
      const res = await requestTitle(d.item.media_type, d.item.id, '', acceptRisk)
      const data = await getTitle(d.item.media_type, d.item.id).catch(() => d.data)
      batch(() => {
        quotaFrom(res)
        if (st.detail && st.detail.item.id === d.item.id) {
          st.detail = {
            item: d.item, data, done: true,
            message: res.result === 'followed' ? $L('Done: we will let you know in My requests when it is ready.') : $L('Requested. You can follow it in My requests.'),
          }
        }
        st.button = 0
        if (st.results) st.results = st.results.map((r) => (r.id === d.item.id && r.media_type === d.item.media_type ? { ...r, request: data && data.request } : r))
      })
    } catch (e) {
      st.detail = { ...d, sending: false, message: errorText(e), needsRisk: e.message === 'requiere_aceptar_riesgo' }
    }
  }
  const inLibrary = () => st.detail && st.detail.data && st.detail.data.library && st.detail.data.library.found
  const buttons = createMemo(() => {
    const d = st.detail
    if (!d) return []
    const list = []
    if (inLibrary()) list.push({ id: 'watch', label: $L('Watch on EsPlay'), main: true })
    else if (d.data && d.data.following) list.push({ id: 'following', label: $L('You follow it'), disabled: true })
    else if (d.needsRisk) list.push({ id: 'risk', label: $L('Request anyway'), main: true })
    else if (d.data) list.push({ id: 'request', label: d.sending ? $L('Sending...') : d.data.request ? $L('I am interested') : $L('Request'), main: true })
    list.push({ id: 'back', label: $L('Back') })
    let x = 0
    return list.map((b) => {
      const out = { ...b, x, w: pillWidth(b.label) }
      x += out.w + 14
      return out
    })
  })
  const closeTitle = () => (st.detail = null)
  const pressButton = () => {
    const b = buttons()[Math.min(st.button, buttons().length - 1)]
    if (!b || b.disabled) return
    if (b.id === 'back') closeTitle()
    else if (b.id === 'watch') router.to(`/details/${st.detail.data.library.item_id}`)
    else submit(b.id === 'risk')
  }

  const tabs = createMemo(() => {
    const a = $L('Request a title')
    const b = $L('My requests')
    return [{ id: 'search', label: a, x: LEFT, w: pillWidth(a) }, { id: 'mine', label: b, x: LEFT + pillWidth(a) + 12, w: pillWidth(b) }]
  })
  const focusCell = (i) => {
    const last = (st.results || []).length - 1
    if (last < 0) return
    const at = Math.max(0, Math.min(last, i))
    const top = Math.floor(at / COLUMNS) * CELL_H
    const room = 1080 - LIST_Y
    batch(() => {
      st.zone = 'grid'
      st.cell = at
      if (top < st.scroll) st.scroll = top
      else if (top + CELL_H > st.scroll + room) st.scroll = top + CELL_H - room
    })
  }
  const focusRow = (i) => {
    const last = (st.mine || []).length - 1
    if (last < 0) return
    const at = Math.max(0, Math.min(last, i))
    const room = 1080 - MINE_Y
    batch(() => {
      st.zone = 'mine'
      st.row = at
      if (at * MINE_H < st.mineScroll) st.mineScroll = at * MINE_H
      else if ((at + 1) * MINE_H > st.mineScroll + room) st.mineScroll = (at + 1) * MINE_H - room
    })
  }
  const move = (dx, dy) => {
    if (st.detail) {
      if (dx) st.button = Math.max(0, Math.min(buttons().length - 1, st.button + dx))
    } else if (st.zone === 'tabs') {
      if (dx) st.tabCur = Math.max(0, Math.min(1, st.tabCur + dx))
      else if (dy > 0 && st.tab === 'search') st.zone = 'field'
      else if (dy > 0) focusRow(st.row)
    } else if (st.zone === 'field') {
      if (dy < 0) {
        st.zone = 'tabs'
        st.tabCur = 0
      } else if (dy > 0) focusCell(st.cell)
    } else if (st.zone === 'grid') {
      if (dx) {
        if ((dx < 0 && st.cell % COLUMNS > 0) || (dx > 0 && st.cell % COLUMNS < COLUMNS - 1)) focusCell(st.cell + dx)
      } else if (dy < 0 && st.cell < COLUMNS) st.zone = 'field'
      else if (dy < 0 || Math.floor(st.cell / COLUMNS) < Math.floor((st.results.length - 1) / COLUMNS)) focusCell(st.cell + dy * COLUMNS)
    } else if (dy < 0 && st.row === 0) {
      st.zone = 'tabs'
      st.tabCur = 1
    } else if (dy) focusRow(st.row + dy)
  }
  const enter = () => {
    if (st.detail) pressButton()
    else if (st.zone === 'tabs') openTab(tabs()[st.tabCur].id)
    else if (st.zone === 'field') {
      st.typing = true
      field.open()
    } else if (st.zone === 'grid') openTitle(st.results[st.cell])
    else {
      const row = st.mine[st.row]
      if (row && row.kind !== 'reporte' && row.tmdb_id) openTitle({ id: row.tmdb_id, media_type: row.media_type, title: row.title, year: row.year, poster: row.poster })
    }
  }
  const handle = (fn) => () => {
    fn()
    return true
  }
  onMount(() => {
    getStore().navSection = 'seerr'
    if (root && active()) root.setFocus()
  })
  createEffect(
    on(
      active,
      (shown) => {
        if (!shown) return
        getStore().navSection = 'seerr'
        if (st.tab === 'mine') loadMine()
      },
      { defer: true },
    ),
  )
  onCleanup(() => {
    my.gone = true
    clearTimeout(my.timer)
  })

  const cells = keyed(
    createMemo(() => (st.results || []).map((r, i) => ({ k: r.media_type + r.id, i, r })).filter((c) => {
      const top = Math.floor(c.i / COLUMNS) * CELL_H
      return top + CELL_H > st.scroll - 300 && top < st.scroll + 1400
    })),
    (c) => c.k,
  )
  const rows = keyed(
    createMemo(() => (st.mine || []).map((r, i) => ({ k: `${r.kind}-${r.id}`, i, r })).filter((c) => (c.i + 1) * MINE_H > st.mineScroll - 300 && c.i * MINE_H < st.mineScroll + 1400)),
    (c) => c.k,
  )
  const hint = () => {
    if (st.error) return st.error
    if (st.tab === 'mine') return st.mine && !st.mine.length ? $L('You have no requests or reports yet.') : ''
    if (st.results) return st.results.length ? '' : $L('No results')
    return st.searching ? '' : $L('Type the title you want. If it is not on EsPlay you can request it.')
  }

  const Detail = () => {
    const d = () => st.detail
    const data = () => d().data
    const req = () => (data() && !inLibrary() ? data().request : null)
    const es = () => data() && data().es
    const notes = () => {
      if (d().loading) return [{ text: $L('Loading...'), color: MUTED }]
      const list = []
      if (es() && es().length) list.push({ text: $L('In Spain on: {list}').replace('{list}', es().join(', ')), color: MUTED })
      else if (es() && !inLibrary()) list.push({ text: $L('It is not on any platform in Spain: it may not be possible to get it.'), color: '#fbbf24ff' })
      if (req()) {
        list.push({ text: [$L('Already requested'), status(req().status).label, interested(req().followers)].join(' · '), color: '#ffffffff' })
        if (!data().following) list.push({ text: $L('"I am interested" does not use up your requests.'), color: MUTED })
      }
      if (d().message) list.push({ text: d().message, color: d().done ? '#4ade80ff' : '#ff6b6bff' })
      if (data() && !req() && !inLibrary() && quota()) list.push({ text: quota(), color: MUTED })
      return list
    }
    return (
      <view width={1920} height={1080} color="#000000ff">
        <Poster x={LEFT} y={150} w={440} h={660} src={d().item.poster} title={d().item.title} />
        <view x={590} y={150}>
          <Line size={22} color={MUTED} text={[kindText(d().item.media_type), d().item.year].filter(Boolean).join(' · ')} />
          <Line y={36} size={46} weight="bold" w={1200} text={d().item.title} />
          <Line y={116} size={23} lines={7} w={1200} text={d().item.overview || ''} color="#d4d4d8ff" />
          <For each={buttons()}>
            {(b, i) => <Pill x={b.x} y={360} w={b.w} label={b.label} on={b.main} disabled={b.disabled} focused={Math.min(st.button, buttons().length - 1) === i()} onPointerOver={() => (st.button = i())} />}
          </For>
          <For each={notes()}>{(n, i) => <Line y={446 + i() * 40} size={22} w={1200} text={n.text} color={n.color} />}</For>
        </view>
      </view>
    )
  }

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
      onBack={handle(() => (st.detail ? closeTitle() : router.back()))}
    >
      <view ref={own} width={1} height={1} />
      <Line x={LEFT} y={30} size={40} weight="bold" text={$L('Requests')} />
      <Line x={LEFT + 620} y={112} size={20} color={MUTED} text={quota()} />
      <For each={tabs()}>
        {(t, i) => (
          <Pill x={t.x} y={98} w={t.w} label={t.label} on={st.tab === t.id} focused={st.zone === 'tabs' && st.tabCur === i()} onPointerOver={() => {
            st.zone = 'tabs'
            st.tabCur = i()
          }} />
        )}
      </For>
      <view alpha={st.tab === 'search' ? 1 : 0} width={1920} height={1080}>
        <field.Field x={LEFT} y={180} w={900} placeholder={$L('Search for a movie or series')} focused={st.zone === 'field'} editing={st.typing} onPointerOver={() => (st.zone = 'field')} />
        <view y={LIST_Y} width={1920} height={1080 - LIST_Y} clipping>
          <view x={LEFT} y={6 - st.scroll} transition={{ y: { duration: 220, easing: 'ease-out' } }}>
            <For each={cells.keys()}>
              {(k) => {
                const c = cells.item(k)
                const r = () => c().r
                const badge = () => (r().library_item_id ? $L('On EsPlay') : r().request ? `${$L('Asked for')} · ${r().request.followers}` : '')
                return (
                  <view x={(c().i % COLUMNS) * (CELL_W + CELL_GAP)} y={Math.floor(c().i / COLUMNS) * CELL_H} width={CELL_W} height={CELL_H} onPointerOver={() => focusCell(c().i)}>
                    <Poster w={CELL_W} h={POSTER_H} src={r().poster} title={r().title} />
                    <Badge x={10} y={10} text={badge()} color={r().library_item_id ? GREEN : RED} />
                    <view width={CELL_W} height={POSTER_H} borderRadius={12} color="#00000000" border={focusRing()} alpha={st.zone === 'grid' && st.cell === c().i ? 1 : 0} />
                    <Line y={POSTER_H + 8} size={20} weight="bold" w={CELL_W} text={r().title} />
                    <Line y={POSTER_H + 36} size={17} w={CELL_W} color={MUTED} text={[kindText(r().media_type), r().year].filter(Boolean).join(' · ')} />
                  </view>
                )
              }}
            </For>
          </view>
        </view>
      </view>
      <view alpha={st.tab === 'mine' ? 1 : 0} y={MINE_Y} width={1920} height={1080 - MINE_Y} clipping>
        <view x={LEFT} y={4 - st.mineScroll} transition={{ y: { duration: 220, easing: 'ease-out' } }}>
          <For each={rows.keys()}>
            {(k) => {
              const c = rows.item(k)
              const r = () => c().r
              const report = () => r().kind === 'reporte'
              const badge = () => (report() && r().status === 'hecha' ? { ...status('hecha'), label: $L('Solved') } : status(r().status))
              const sub = () =>
                [
                  report() ? r().note : [kindText(r().media_type), r().year].filter(Boolean).join(' · '),
                  r().mine ? $L('Requested on {date}').replace('{date}', r().created) : $L('You joined'),
                  !report() && r().followers > 1 ? interested(r().followers) : '',
                ].filter(Boolean).join(' · ')
              return (
                <view y={c().i * MINE_H} width={WIDTH} height={MINE_H - 12} onPointerOver={() => focusRow(c().i)}>
                  <view width={WIDTH} height={MINE_H - 12} borderRadius={14} color={CHIP} />
                  <view width={WIDTH} height={MINE_H - 12} borderRadius={14} color="#00000000" border={focusRing()} alpha={st.zone === 'mine' && st.row === c().i ? 1 : 0} />
                  <view alpha={report() ? 0 : 1}>
                    <Poster x={14} y={11} w={72} h={108} src={r().poster} title="" />
                  </view>
                  <view x={32} y={46} width={38} height={38} src="icons/report_problem_outlined.webp" color={RED} alpha={report() ? 1 : 0} />
                  <Line x={110} y={r().admin_note ? 16 : 30} size={25} weight="bold" w={1300} text={report() ? `${$L('Report')} · ${r().title}` : r().title} />
                  <Line x={110} y={r().admin_note ? 52 : 68} size={19} w={1300} color={MUTED} text={sub()} />
                  <Line x={110} y={84} size={19} w={1300} text={r().admin_note ? `${$L('Reply')}: «${r().admin_note}»` : ''} />
                  <Badge right x={WIDTH - 24} y={50} text={badge().label} color={badge().color} />
                </view>
              )
            }}
          </For>
        </view>
      </view>
      <Line x={LEFT} y={st.tab === 'mine' ? 200 : 300} size={24} w={WIDTH} color={st.error ? '#ff6b6bff' : MUTED} text={hint()} alpha={hint() ? 1 : 0} />
      <Spinner x={928} y={560} size={64} alpha={(st.tab === 'search' && st.searching && !st.results) || (st.tab === 'mine' && !st.mine) ? 1 : 0} />
      <Show when={st.detail}>
        <Detail />
      </Show>
      <field.Board />
    </view>
  )
}
