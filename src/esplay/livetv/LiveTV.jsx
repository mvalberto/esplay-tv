import $L from '../../services/i18n.js'
import { For, batch, createEffect, createMemo, createSelector, on, onCleanup, onMount } from 'solid-js'
import Spinner from '../../ui/components/Spinner.jsx'
import { keyed } from '../../ui/components/library/pageKit.js'
import { reactive } from '../../state/reactive.js'
import { getStore } from '../../state/store.js'
import * as settings from '../../state/settings.js'
import { router } from '../../app/router.js'
import { api, getServerUrl, getUserId } from '../../services/jellyfinApi.js'
import { isLiveTvLibrary } from '../../utils/liveTvLibrary.js'
import { loadLiveTv, peekLiveTv, restoreLiveTvCache } from '../liveTvCache.js'
import { CHIP, EDGE, MUTED, SORTS, channelCard, itemsOf, programCard, sortChannels, sortLabel, tagThumb } from './model.js'
import { COVER, Card, Line, PILL_H, Pill, TagName, focusRing, pillWidth, tagNameWidth } from './pieces.jsx'
import { hex } from '../../ui/color.js'

// EsPlay's live TV: the channel tags from Emby, what is on now and a row per tag, and the Tags view
// with a tag's channels in a grid. The guide and the recordings are one tab away. `tagId` opens on a tag.
const LEFT = 90
const RIGHT = 1830
const BODY_Y = 170
const BODY_H = 1080 - BODY_Y
const GAP = 24
// A tag can hold hundreds of channels, so its row keeps to the first ones.
const ROW_SIZE = 20
const SHAPES = {
  chips: { h: 60, body: 60 },
  posters: { w: 200, h: 300, body: 364 },
  channels: { w: 280, h: 158, body: 222 },
}
const HEAD = 48
const laneHeight = (shape) => HEAD + SHAPES[shape].body + 34

// The Tags view: the rail of tags on the left, the grid on the right.
const RAIL_W = 350
const RAIL_STEP = 58
const GRID_X = LEFT + RAIL_W + 40
const GRID_W = RIGHT - GRID_X
const GRID_Y = BODY_Y + 156
const GRID_H = 1080 - GRID_Y
const GRID_COLUMNS = [6, 5, 4, 3]
const DEFAULT_SIZE = 2
// Running down the rail only loads the tag focus stops on.
const RAIL_SETTLE_MS = 350

export default function LiveTV(props) {
  const store = getStore()
  const server = getServerUrl()
  const st = reactive({
    view: 'home', zone: 'tabs', tab: 0, loading: true,
    tags: [], lanes: [], lane: 0, scroll: 0, laneScroll: {},
    rail: 0, tagId: '', channels: null, cell: 0, gridScroll: 0, control: 0,
  })
  const my = { cols: {}, asked: {}, settle: null, gone: false }
  let root
  const active = () => !props.page || props.page.active()

  const tabs = createMemo(() => {
    let x = LEFT
    return [
      { id: 'home', label: $L('Home') },
      ...(st.tags.length ? [{ id: 'tags', label: $L('Tags') }] : []),
      { id: 'guide', label: $L('Guide') },
      { id: 'recordings', label: $L('Recordings') },
    ].map((t) => {
      const w = pillWidth(t.label)
      const out = { ...t, x, w }
      x += w + 12
      return out
    })
  })

  // Home's rows.
  const rowLane = (tag, cards) => ({ k: 'tag:' + tag.Id, tag, shape: 'channels', title: tag.Name, cards })
  const setLane = (k, next) => (st.lanes = next ? st.lanes.map((l) => (l.k === k ? next : l)) : st.lanes.filter((l) => l.k !== k))
  const buildLanes = (tags, onNow) => {
    const lanes = []
    if (tags.length) {
      let x = 0
      const cards = tags.map((tag) => {
        const w = Math.round(tagNameWidth(tag.Name, 20) + 44)
        const card = { k: tag.Id, raw: tag, x, w }
        x += w + 12
        return card
      })
      lanes.push({ k: 'tags', shape: 'chips', title: $L('Tags'), cards })
    }
    if (onNow.length) lanes.push({ k: 'onnow', shape: 'posters', title: $L('On now'), cards: onNow.map((p) => programCard(server, p)) })
    tags.forEach((tag) => {
      const kept = st.lanes.find((l) => l.k === 'tag:' + tag.Id)
      const stored = peekLiveTv('row:' + tag.Id)
      const cards = (kept && kept.cards) || (stored && stored.length ? stored.map((c) => channelCard(server, c)) : null)
      if (my.asked[tag.Id] !== 'empty') lanes.push(rowLane(tag, cards))
    })
    batch(() => {
      const was = st.lanes[st.lane]
      st.lanes = lanes
      const at = was ? lanes.findIndex((l) => l.k === was.k) : -1
      st.lane = Math.max(0, at >= 0 ? at : Math.min(st.lane, lanes.length - 1))
    })
  }
  const laneTops = createMemo(() => {
    let y = 0
    return st.lanes.map((l) => {
      const top = y
      y += laneHeight(l.shape)
      return top
    })
  })
  // Rows load as they come near the screen.
  const askLane = (lane) => {
    if (!lane.tag || my.asked[lane.tag.Id]) return
    my.asked[lane.tag.Id] = 'asked'
    loadLiveTv('row:' + lane.tag.Id, () => api.getLiveTvChannelsWithTag(lane.tag.Id, ROW_SIZE).then(itemsOf), { persist: true })
      .catch(() => null)
      .then((list) => {
        if (my.gone) return
        if (!list) my.asked[lane.tag.Id] = ''
        else if (list.length) setLane(lane.k, rowLane(lane.tag, list.map((c) => channelCard(server, c))))
        else {
          my.asked[lane.tag.Id] = 'empty'
          const focused = st.lanes[st.lane]
          batch(() => {
            setLane(lane.k, null)
            st.lane = Math.max(0, Math.min(st.lanes.length - 1, focused ? st.lanes.findIndex((l) => l.k === focused.k) : 0))
          })
        }
      })
  }
  const near = (top, h, scroll, room) => top + h > scroll - 500 && top < scroll + room + 500
  const shownLanes = createMemo(() => st.lanes.map((l, i) => ({ ...l, i, top: laneTops()[i] })).filter((l) => near(l.top, laneHeight(l.shape), st.scroll, BODY_H)))
  createEffect(() => st.view === 'home' && shownLanes().forEach(askLane))
  const lanes = keyed(shownLanes, (l) => l.k)

  const col = () => {
    const lane = st.lanes[st.lane]
    return lane ? my.cols[lane.k] || 0 : 0
  }
  const cardX = (lane, i) => (lane.shape === 'chips' ? lane.cards[i].x : i * (SHAPES[lane.shape].w + GAP))
  const cardW = (lane, i) => (lane.shape === 'chips' ? lane.cards[i].w : SHAPES[lane.shape].w)
  const focusLane = (i, c) => {
    const lane = st.lanes[i]
    if (!lane) return
    const count = lane.cards ? lane.cards.length : 1
    const at = Math.max(0, Math.min(count - 1, c === undefined ? my.cols[lane.k] || 0 : c))
    my.cols[lane.k] = at
    batch(() => {
      st.zone = 'lanes'
      st.lane = i
      if (lane.cards) {
        const x = cardX(lane, at)
        const scroll = st.laneScroll[lane.k] || 0
        const room = RIGHT - LEFT
        const next = x < scroll ? x : x + cardW(lane, at) > scroll + room ? x + cardW(lane, at) - room : scroll
        st.laneScroll = { ...st.laneScroll, [lane.k]: next, $focus: lane.k + '|' + at }
      } else st.laneScroll = { ...st.laneScroll, $focus: lane.k + '|0' }
      const top = laneTops()[i]
      const bottom = top + laneHeight(lane.shape)
      if (top < st.scroll) st.scroll = top
      else if (bottom > st.scroll + BODY_H) st.scroll = bottom - BODY_H
    })
  }
  const isCard = createSelector(() => (st.view === 'home' && st.zone === 'lanes' ? st.laneScroll.$focus : ''))

  // The Tags view.
  const sort = () => (SORTS.indexOf(settings.get('esplayTagChannelsSort')) >= 0 ? settings.get('esplayTagChannelsSort') : 'server')
  const size = () => (GRID_COLUMNS[settings.get('esplayTagChannelsGridSize')] ? settings.get('esplayTagChannelsGridSize') : DEFAULT_SIZE)
  const columns = () => GRID_COLUMNS[size()]
  const cellW = () => Math.floor((GRID_W - (columns() - 1) * GAP) / columns())
  const cellH = () => Math.round((cellW() * 9) / 16)
  const rowH = () => cellH() + 64 + 24
  const selected = () => st.tags.find((t) => t.Id === st.tagId)
  const channels = createMemo(() => (st.channels ? sortChannels(st.channels, sort()) : []))
  const cells = keyed(
    createMemo(() => {
      const per = columns()
      const from = Math.max(0, Math.floor((st.gridScroll - 300) / rowH())) * per
      const to = Math.ceil((st.gridScroll + GRID_H + 300) / rowH()) * per
      return channels().slice(from, to).map((c, i) => ({ ...channelCard(server, c), i: from + i }))
    }),
    (c) => c.k,
  )
  const loadTag = (tagId) => loadLiveTv('tag:' + tagId, () => api.getLiveTvChannelsWithTag(tagId).then(itemsOf))
  const selectTag = (tag) => {
    clearTimeout(my.settle)
    if (!tag || tag.Id === st.tagId) return
    batch(() => {
      st.tagId = tag.Id
      st.channels = peekLiveTv('tag:' + tag.Id)
      st.cell = 0
      st.gridScroll = 0
    })
    loadTag(tag.Id).catch(() => st.channels || []).then((list) => {
      if (!my.gone && st.tagId === tag.Id) st.channels = list
    })
  }
  const railScroll = () => Math.max(0, Math.min(st.tags.length * RAIL_STEP - BODY_H + 30, st.rail * RAIL_STEP - BODY_H / 2))
  const focusRail = (i) => {
    if (!st.tags[i]) return
    st.zone = 'rail'
    st.rail = i
    clearTimeout(my.settle)
    my.settle = setTimeout(() => selectTag(st.tags[i]), RAIL_SETTLE_MS)
  }
  const focusCell = (i) => {
    const last = channels().length - 1
    if (last < 0) return
    const at = Math.max(0, Math.min(last, i))
    const top = Math.floor(at / columns()) * rowH()
    batch(() => {
      st.zone = 'grid'
      st.cell = at
      if (top < st.gridScroll) st.gridScroll = top
      else if (top + rowH() > st.gridScroll + GRID_H) st.gridScroll = top + rowH() - GRID_H
    })
  }
  const controls = createMemo(() => {
    const label = `${$L('Sort')}: ${sortLabel(sort())}`
    const w = pillWidth(label)
    const right = GRID_X + GRID_W - 24
    return [
      { id: 'sort', label, w, x: right - 2 * 74 - w },
      { id: 'smaller', label: '−', w: 62, x: right - 2 * 74 + 12, disabled: size() === 0 },
      { id: 'bigger', label: '+', w: 62, x: right - 62, disabled: size() === GRID_COLUMNS.length - 1 },
    ]
  })
  const openTag = (tag) => {
    batch(() => {
      st.view = 'tags'
      st.rail = Math.max(0, st.tags.findIndex((t) => t.Id === tag.Id))
      st.zone = 'rail'
      st.tab = tabs().findIndex((t) => t.id === 'tags')
    })
    selectTag(tag)
  }
  const showHome = () => {
    clearTimeout(my.settle)
    batch(() => {
      st.view = 'home'
      st.zone = 'tabs'
      st.tab = 0
    })
  }

  const openChannel = (channel, lineup) => router.to(`/livetv/channel/${channel.Id}`, { channel, lineup })
  const chooseTab = () => {
    const id = tabs()[st.tab].id
    if (id === 'home') showHome()
    else if (id === 'tags') openTag(selected() || st.tags[0])
    else router.to(id === 'guide' ? '/livetv/guide' : '/recordings')
  }
  const chooseCard = () => {
    const lane = st.lanes[st.lane]
    const card = lane && lane.cards && lane.cards[col()]
    if (!card) return
    if (lane.shape === 'chips') openTag(card.raw)
    else if (lane.tag) router.to(`/livetv/channel/${card.raw.Id}`, { channel: card.raw, tagId: lane.tag.Id })
    else router.to(`/livetv/channel/${card.raw.ChannelId}`)
  }
  const chooseControl = () => {
    const c = controls()[st.control]
    if (c.disabled) return
    if (c.id === 'sort') settings.update({ esplayTagChannelsSort: SORTS[(SORTS.indexOf(sort()) + 1) % SORTS.length] })
    else settings.update({ esplayTagChannelsGridSize: size() + (c.id === 'bigger' ? 1 : -1) })
    st.cell = 0
    st.gridScroll = 0
  }
  const enter = () => {
    if (st.zone === 'tabs') chooseTab()
    else if (st.zone === 'lanes') chooseCard()
    else if (st.zone === 'rail') {
      selectTag(st.tags[st.rail])
      focusCell(st.cell)
    } else if (st.zone === 'controls') chooseControl()
    else if (channels()[st.cell]) openChannel(channels()[st.cell], channels())
  }
  const move = (dx, dy) => {
    if (st.zone === 'tabs') {
      if (dx) st.tab = Math.max(0, Math.min(tabs().length - 1, st.tab + dx))
      else if (dy > 0 && st.view === 'tags') focusRail(st.rail)
      else if (dy > 0) focusLane(st.lane)
    } else if (st.zone === 'lanes') {
      if (dx) focusLane(st.lane, col() + dx)
      else if (st.lane + dy < 0) st.zone = 'tabs'
      else focusLane(st.lane + dy)
    } else if (st.zone === 'rail') {
      if (dx > 0) {
        selectTag(st.tags[st.rail])
        focusCell(st.cell)
      } else if (dy && st.rail + dy < 0) st.zone = 'tabs'
      else if (dy) focusRail(st.rail + dy)
    } else if (st.zone === 'controls') {
      if (dx < 0 && st.control === 0) focusRail(st.rail)
      else if (dx) st.control = Math.min(controls().length - 1, st.control + dx)
      else if (dy < 0) st.zone = 'tabs'
      else focusCell(st.cell)
    } else {
      const per = columns()
      if (dx < 0 && st.cell % per === 0) focusRail(st.tags.findIndex((t) => t.Id === st.tagId))
      else if (dx > 0 && st.cell % per === per - 1) return
      else if (dx) focusCell(st.cell + dx)
      else if (dy < 0 && st.cell < per) st.zone = 'controls'
      else if (dy > 0 && Math.floor(st.cell / per) === Math.floor((channels().length - 1) / per)) return
      else focusCell(st.cell + dy * per)
    }
  }
  const back = () => {
    if (st.view === 'tags' && !props.tagId) showHome()
    else router.back()
  }
  const handle = (fn) => () => {
    fn()
    return true
  }

  const navSection = () => {
    const lib = (store.libraries || []).find(isLiveTvLibrary)
    if (lib) store.navSection = lib.Id
  }
  const load = async () => {
    await restoreLiveTvCache(server + '|' + getUserId())
    if (my.gone) return
    let onNow = peekLiveTv('onNow') || []
    const showTags = (list) => {
      st.tags = list
      buildLanes(list, onNow)
      if (props.tagId && !st.tagId) {
        const tag = list.find((t) => t.Id === props.tagId)
        if (tag) openTag(tag)
      }
    }
    const kept = peekLiveTv('tags')
    if (kept) {
      showTags(kept)
      st.loading = false
    }
    await Promise.all([
      loadLiveTv('tags', () => api.getLiveTvChannelTags().then((r) => itemsOf(r).filter((t) => t && t.Id)), { persist: true }).then(
        (list) => !my.gone && showTags(list),
        () => {},
      ),
      loadLiveTv('onNow', () => api.getLiveTvAiringPrograms(12).then((r) => itemsOf(r).filter((p) => p.ChannelId))).then(
        (list) => {
          onNow = list
          if (!my.gone) buildLanes(st.tags, onNow)
        },
        () => {},
      ),
    ])
    if (!my.gone) st.loading = false
  }

  onMount(() => {
    navSection()
    load()
    if (root && active()) root.setFocus()
  })
  createEffect(
    on(
      active,
      (shown) => {
        if (!shown) return
        navSection()
        load()
      },
      { defer: true },
    ),
  )
  onCleanup(() => {
    my.gone = true
    clearTimeout(my.settle)
  })

  const LaneCards = (p) => {
    const lane = () => p.lane
    const shape = () => SHAPES[lane().shape]
    const scroll = () => st.laneScroll[lane().k] || 0
    const cards = keyed(
      () =>
        (lane().cards || [])
          .map((c, i) => ({ ...c, i, x: cardX(lane(), i), w: cardW(lane(), i) }))
          .filter((c) => c.x + c.w > scroll() - 700 && c.x < scroll() + 2600),
      (c) => c.k,
    )
    return (
      <view y={HEAD} width={1920} height={shape().body}>
        <view x={LEFT - scroll()} transition={{ x: { duration: 220, easing: 'ease-out' } }}>
          <For each={cards.keys()}>
            {(k) => {
              const c = cards.item(k)
              const on = () => isCard(lane().k + '|' + c().i)
              const over = () => st.zone !== 'lanes' || !on() ? focusLane(lane().i, c().i) : undefined
              return lane().shape === 'chips' ? (
                <view x={c().x} y={4} width={c().w} height={52} onPointerOver={over}>
                  <view width={c().w} height={52} borderRadius={14} color={CHIP} border={{ width: 2, color: hex(EDGE) }} />
                  <view width={c().w} height={52} borderRadius={14} color="#00000000" border={focusRing()} alpha={on() ? 1 : 0} />
                  <TagName x={22} y={12} size={20} w={c().w} name={c().raw.Name} />
                </view>
              ) : (
                <Card c={c()} x={c().x} y={0} w={c().w} h={shape().h} focused={on()} onPointerOver={over} />
              )
            }}
          </For>
        </view>
        <view x={LEFT} width={SHAPES.channels.w} height={SHAPES.channels.h} borderRadius={14} color={CHIP} alpha={lane().cards ? 0 : 1} border={isCard(lane().k + '|0') ? focusRing() : { width: 2, color: hex(EDGE) }} />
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
      onBack={handle(back)}
    >
      <Line x={LEFT} y={30} size={40} weight="bold" text={$L('Live TV')} />
      <For each={tabs()}>
        {(t, i) => (
          <Pill
            x={t.x}
            y={98}
            w={t.w}
            label={t.label}
            on={st.view === t.id}
            focused={st.zone === 'tabs' && st.tab === i()}
            onPointerOver={() => {
              st.zone = 'tabs'
              st.tab = i()
            }}
          />
        )}
      </For>

      <view y={BODY_Y} width={1920} height={BODY_H} clipping alpha={st.view === 'home' ? 1 : 0}>
        <view y={-st.scroll} width={1920} transition={{ y: { duration: 220, easing: 'ease-out' } }}>
          <For each={lanes.keys()}>
            {(k) => {
              const lane = lanes.item(k)
              return (
                <view y={lane().top} width={1920} height={laneHeight(lane().shape)}>
                  {lane().tag ? <TagName x={LEFT} y={2} size={28} w={1400} name={lane().title} /> : <Line x={LEFT} y={2} size={28} weight="bold" text={lane().title} />}
                  <LaneCards lane={lane()} />
                </view>
              )
            }}
          </For>
        </view>
      </view>

      <view alpha={st.view === 'tags' ? 1 : 0} width={1920} height={1080}>
        <view y={BODY_Y} width={GRID_X - 10} height={BODY_H} clipping>
          <view y={-railScroll()} transition={{ y: { duration: 220, easing: 'ease-out' } }}>
            <For each={st.tags}>
              {(tag, i) => {
                const chosen = () => st.tagId === tag.Id
                const thumb = tagThumb(server, tag, 160)
                return (
                  <view x={LEFT} y={6 + i() * RAIL_STEP} width={RAIL_W} height={52} onPointerOver={() => focusRail(i())}>
                    <view width={RAIL_W} height={52} borderRadius={10} color="#ffffffff" alpha={chosen() ? 1 : 0} />
                    <view x={14} y={10} width={56} height={32} borderRadius={5} src={thumb} textureOptions={COVER} alpha={thumb ? 1 : 0} />
                    <TagName x={thumb ? 84 : 18} y={12} size={21} w={RAIL_W - (thumb ? 98 : 32)} name={tag.Name} on={chosen()} />
                    <view width={RAIL_W} height={52} borderRadius={10} color="#00000000" border={focusRing()} alpha={st.zone === 'rail' && st.rail === i() ? 1 : 0} />
                  </view>
                )
              }}
            </For>
          </view>
        </view>
        <view x={GRID_X} y={BODY_Y} width={GRID_W} height={140}>
          <view width={GRID_W} height={140} borderRadius={14} src={tagThumb(server, selected(), 1280)} textureOptions={COVER} alpha={tagThumb(server, selected(), 1280) ? 1 : 0} />
          <view width={GRID_W} height={140} borderRadius={14} color={CHIP} alpha={tagThumb(server, selected(), 1280) ? 0 : 1} />
          <view width={GRID_W} height={140} borderRadius={14} color="#00000099" />
          <TagName x={28} y={50} size={30} w={GRID_W - 560} name={selected() ? selected().Name : ''} />
        </view>
        <For each={controls()}>
          {(c, i) => (
            <Pill
              x={c.x}
              y={BODY_Y + (140 - PILL_H) / 2}
              w={c.w}
              label={c.label}
              disabled={c.disabled}
              focused={st.zone === 'controls' && st.control === i()}
              onPointerOver={() => {
                st.zone = 'controls'
                st.control = i()
              }}
            />
          )}
        </For>
        <view x={GRID_X - 6} y={GRID_Y} width={GRID_W + 12} height={GRID_H} clipping>
          <view x={6} y={6 - st.gridScroll} transition={{ y: { duration: 220, easing: 'ease-out' } }}>
            <For each={cells.keys()}>
              {(k) => {
                const c = cells.item(k)
                return (
                  <Card
                    c={c()}
                    x={(c().i % columns()) * (cellW() + GAP)}
                    y={Math.floor(c().i / columns()) * rowH()}
                    w={cellW()}
                    h={cellH()}
                    focused={st.zone === 'grid' && st.cell === c().i}
                    onPointerOver={() => focusCell(c().i)}
                  />
                )
              }}
            </For>
          </view>
        </view>
        <Spinner x={GRID_X + GRID_W / 2 - 32} y={600} size={64} alpha={st.view === 'tags' && !st.channels ? 1 : 0} />
        <Line x={GRID_X + GRID_W / 2} y={600} center size={22} color={MUTED} text={$L('This tag has no channels.')} alpha={st.channels && !st.channels.length ? 1 : 0} />
      </view>

      <Spinner x={928} y={508} size={64} alpha={st.loading && !st.lanes.length ? 1 : 0} />
      <Line x={960} y={500} center size={22} color={MUTED} text={$L('This server has no channel tags yet.')} alpha={!st.loading && !st.lanes.length ? 1 : 0} />
    </view>
  )
}
