// EsPlay sign in: the viewer types only a username and password, the panel says which Emby server
// holds the account, and the app signs in there itself.
import { getDeviceInfo } from '../services/jellyfinApi.js'

const PANEL_LOGIN_URL = 'https://panel.esplay.es/api/app/login'

// The panel may answer with the internal address, so the app uses the public HTTPS one.
const PUBLIC_ADDRESSES = {
  '194.164.172.201': 'https://ep01.esplay.es:8920',
  '5.250.191.4': 'https://ep02.esplay.es:8920',
}
export const publicAddress = (address) => {
  const host = String(address || '').replace(/^[a-z]+:\/\//i, '').split(/[:/]/)[0]
  return PUBLIC_ADDRESSES[host] || address
}

const read = (key) => {
  try {
    return localStorage.getItem(key) || ''
  } catch (e) {
    return ''
  }
}
const write = (key, value) => {
  try {
    if (value) localStorage.setItem(key, value)
    else localStorage.removeItem(key)
  } catch (e) {
    // Storage unavailable
  }
}
const serverKey = (username) => 'esplay_server_' + username.trim().toLowerCase()
export const getCachedServer = (username) => read(serverKey(username))
export const setCachedServer = (username, address) => write(serverKey(username), address)
export const getLastUsername = () => read('esplay_last_username')
export const setLastUsername = (username) => write('esplay_last_username', username.trim())

// Resolves to { address }, or { error: 'credentials' | 'attempts' | 'outdated' | 'unavailable', message }.
export const panelLogin = async (username, password) => {
  const { appName, appVersion } = getDeviceInfo()
  let response
  try {
    response = await fetch(PANEL_LOGIN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.trim(), password, appName, appVersion }),
    })
  } catch (e) {
    return { error: 'unavailable' }
  }
  const body = await response.json().catch(() => null)
  if (response.status === 200 && body && body.address) return { address: publicAddress(body.address) }
  if (response.status === 400 || response.status === 401) return { error: 'credentials' }
  if (response.status === 426) return { error: 'outdated', message: (body && body.message) || null }
  if (response.status === 429) return { error: 'attempts' }
  return { error: 'unavailable' }
}
