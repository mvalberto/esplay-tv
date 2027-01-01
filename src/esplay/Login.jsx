import $L from '../services/i18n.js'
import { createSelector, createSignal, onCleanup, onMount } from 'solid-js'
import Keyboard from '../ui/components/Keyboard.jsx'
import LoginButton from '../ui/components/account/LoginButton.jsx'
import LoginField from '../ui/components/account/LoginField.jsx'
import { loginColors, spacingFor, themeDy } from '../ui/components/account/look.js'
import { usesNativeKeyboard } from '../ui/components/account/nativeInput.js'
import { fontFor, textReady, uiFont } from '../ui/text.js'
import { theme } from '../ui/theme.js'
import { hex } from '../ui/color.js'
import * as jellyfinApi from '../services/jellyfinApi.js'
import { detectServerType, getSignInMessage } from '../utils/connectionErrors.js'
import * as auth from '../state/auth.js'
import { getStore } from '../state/store.js'
import { reactive } from '../state/reactive.js'
import { enterApp } from '../state/shell/gate.js'
import { requestExit } from '../state/shell/exit.js'
import { router } from '../app/router.js'
import { hideBootSplash } from './bootSplash.js'
import * as panel from './panel.js'

// EsPlay's sign-in: a username and a password, never a server. The panel says which server holds
// the account. `mode` is addUser or addServer when the account menu opened it over a signed-in app.
const CARD_W = 1000
const CARD_H = 560
const PAD = 54
const FIELD_W = CARD_W - 2 * PAD
const EYE_W = 88
const FIELDS = {
  user: { prop: 'username', purpose: 'username', password: false },
  pass: { prop: 'password', purpose: 'password', password: true },
}

// Signs in to one server. Resolves to { result, url } or { error }.
const signInTo = async (address, name, secret) => {
  try {
    jellyfinApi.setServerType('jellyfin')
    jellyfinApi.setServer(address)
    const info = await jellyfinApi.api.getPublicInfo()
    const serverType = detectServerType(info.ProductName, info.Version) || 'emby'
    const result = await auth.login(address, name, secret, { serverName: info.ServerName || 'EsPlay', serverType, serverVersion: info.Version || null })
    return { result, url: address }
  } catch (err) {
    return { error: getSignInMessage(err) }
  }
}

export default function EsplayLogin(props) {
  const store = getStore()
  const s = reactive({ username: panel.getLastUsername(), password: '', shown: false, busy: false, error: '', focusId: 'user', editing: '', dormant: false })
  const adding = () => (props.mode === 'addUser' || props.mode === 'addServer') && store.authenticated
  const isFocus = createSelector(() => (s.dormant ? '' : s.focusId))
  const [ready, setReady] = createSignal(false)
  const bold = uiFont('bold')
  const regular = uiFont()
  const version = `${$L('Version')} ${process.env.REACT_APP_VERSION || ''}`
  const fields = {}
  let own
  let kb
  let editingField = null
  let gone = false
  onCleanup(() => (gone = true))

  const applyFocus = () => (s.editing && !usesNativeKeyboard() ? kb.setFocus() : own.setFocus())
  const focusOn = (id) => {
    s.focusId = id
    s.dormant = false
    applyFocus()
  }
  const rows = () => [['user'], ['pass', 'eye'], adding() ? ['cancel', 'signin'] : ['signin']]
  const move = (dRow, dCol) => {
    if (s.busy) return
    if (s.dormant) return focusOn(s.focusId)
    const list = rows()
    const r = list.findIndex((row) => row.indexOf(s.focusId) >= 0)
    if (dCol) {
      const next = list[r][list[r].indexOf(s.focusId) + dCol]
      if (next) focusOn(next)
      return
    }
    const row = list[r + dRow]
    if (row) focusOn(row[row.length - 1] === 'signin' ? 'signin' : row[0])
  }

  // The server that worked last time goes first, so a regular viewer still gets in while the panel is down.
  const signIn = async () => {
    const name = s.username.trim()
    if (!name || s.busy) return
    s.busy = true
    s.error = ''
    let out = null
    const cached = panel.getCachedServer(name)
    if (cached) {
      out = await signInTo(cached, name, s.password)
      if (!out.result) panel.setCachedServer(name, '')
    }
    if (!out || !out.result) {
      const found = await panel.panelLogin(name, s.password)
      if (found.error) {
        const messages = {
          credentials: $L('Incorrect username or password.'),
          attempts: $L('Too many attempts. Wait a few minutes and try again.'),
          outdated: found.message || $L('This version of the app is outdated. Please update it.'),
        }
        out = { error: messages[found.error] || $L('Could not reach EsPlay. Check your connection and try again.') }
      } else out = await signInTo(found.address, name, s.password)
    }
    if (gone) return
    if (out.result) {
      panel.setCachedServer(name, out.url)
      panel.setLastUsername(name)
      await enterApp(router)
      return
    }
    s.busy = false
    s.error = out.error
    focusOn('pass')
  }

  const onChange = (text) => editingField && (s[FIELDS[editingField].prop] = text)
  const onClose = (submitted) => {
    const id = editingField
    editingField = null
    s.editing = ''
    focusOn(submitted && id === 'user' ? 'pass' : id || s.focusId)
    if (submitted && id === 'pass') signIn()
  }
  const openNative = (id) => {
    const opened = fields[id].openNative({
      value: s[FIELDS[id].prop],
      password: FIELDS[id].password && !s.shown,
      onChange,
      onClose: (submitted, key) => {
        onClose(submitted)
        if (key) move(key === 'up' ? -1 : 1, 0)
        else if (!submitted) s.dormant = true
      },
    })
    if (!opened) s.editing = ''
  }
  const openKeyboard = (id) => {
    const f = FIELDS[id]
    editingField = id
    s.editing = id
    if (usesNativeKeyboard()) return openNative(id)
    kb.open({ value: s[f.prop], purpose: f.purpose, password: f.password, recents: id === 'user' && panel.getLastUsername() ? [panel.getLastUsername()] : [] })
    kb.setFocus()
  }
  const leave = async () => {
    if (s.busy) return
    if (adding()) {
      await auth.resumeServer()
      router.back()
    } else requestExit()
  }
  const activate = () => {
    if (s.busy) return
    const id = s.focusId
    if (FIELDS[id]) openKeyboard(id)
    else if (id === 'eye') s.shown = !s.shown
    else if (id === 'cancel') leave()
    else signIn()
  }

  onMount(async () => {
    await textReady()
    if (gone) return
    setReady(true)
    hideBootSplash()
    if (s.username) focusOn('pass')
  })

  const over = (id) => () => !s.editing && s.focusId !== id && focusOn(id)
  const Line = (p) => (
    <text
      x={CARD_W / 2}
      y={p.y + themeDy(p.size, p.font)}
      mountX={0.5}
      fontFamily={p.font}
      fontSize={p.size}
      lineHeight={p.size * 1.4}
      maxWidth={FIELD_W}
      contain="width"
      textAlign="center"
      color={p.color}
      letterSpacing={spacingFor(p.font)}
    >
      {p.text || ' '}
    </text>
  )
  // The card moves up while the keyboard covers the lower half.
  const top = () => (s.editing ? 20 : 220)
  return (
    <view
      width={1920}
      height={1080}
      color="#000000ff"
      forwardFocus={() => {
        applyFocus()
        return true
      }}
      onUp={() => (move(-1, 0), true)}
      onDown={() => (move(1, 0), true)}
      onLeft={() => (move(0, -1), true)}
      onRight={() => (move(0, 1), true)}
      onEnter={() => {
        if (s.dormant) focusOn(s.focusId)
        else activate()
        return true
      }}
      onBack={() => {
        leave()
        return true
      }}
    >
      <view ref={own} width={1} height={1} />
      <view alpha={ready() ? 1 : 0} width={1920} height={1080}>
        <view x={960 - 295} y={top()} width={590} height={133} src="resources/logo-and-text.webp" alpha={s.editing ? 0 : 1} />
        <view x={960 - CARD_W / 2} y={top() + (s.editing ? 0 : 165)} width={CARD_W} height={CARD_H}>
          <view width={CARD_W} height={CARD_H} borderRadius={33} color="#16161af2" border={{ width: 1, color: hex('#ffffff24') }} />
          <Line y={34} size={40} font={bold} color={theme().onSurface} text={$L('Sign In')} />
          <Line y={96} size={23} font={regular} color={theme().os(0.6)} text={$L('Enter your EsPlay username and password')} />
          <LoginField ref={(n) => (fields.user = n)} x={PAD} y={160} w={FIELD_W} value={s.username} placeholder={$L('Username')} focused={isFocus('user')} onPointerOver={over('user')} editing={s.editing === 'user'} />
          <LoginField
            ref={(n) => (fields.pass = n)}
            x={PAD}
            y={262}
            w={FIELD_W - EYE_W - 16}
            value={s.password}
            placeholder={$L('Password')}
            secret={!s.shown}
            focused={isFocus('pass')}
            onPointerOver={over('pass')}
            editing={s.editing === 'pass'}
          />
          <view x={CARD_W - PAD - EYE_W} y={262} width={EYE_W} height={80} onPointerOver={over('eye')}>
            <view width={EYE_W} height={80} borderRadius={16} color={isFocus('eye') ? '#ffffffff' : theme().os(0.08)} />
            <view x={(EYE_W - 36) / 2} y={22} width={36} height={36} src={s.shown ? 'icons/core_visibility_off.webp' : 'icons/core_visibility.webp'} color={isFocus('eye') ? '#101010ff' : theme().onSurface} />
          </view>
          <Line y={366} size={23} font={fontFor(s.error)} color={loginColors().error} text={s.error} />
          <view alpha={adding() ? 1 : 0}>
            <LoginButton x={PAD} w={FIELD_W / 2 - 10} y={446} label={$L('Cancel')} focused={isFocus('cancel')} onPointerOver={over('cancel')} />
          </view>
          <LoginButton
            kind="primary"
            x={adding() ? CARD_W / 2 + 10 : PAD}
            w={adding() ? FIELD_W / 2 - 10 : FIELD_W}
            y={446}
            label={$L('Sign In')}
            busy={s.busy}
            disabled={!s.username.trim()}
            focused={isFocus('signin')}
            onPointerOver={over('signin')}
          />
        </view>
        <text x={960} y={1020} mountX={0.5} fontFamily={regular} fontSize={20} lineHeight={28} color={theme().os(0.4)} alpha={s.editing ? 0 : 1}>
          {version}
        </text>
      </view>
      <Keyboard ref={(n) => (kb = n)} overlay onKeyboardChange={onChange} onKeyboardClose={onClose} onKeyboardNative={() => editingField && openNative(editingField)} />
    </view>
  )
}
