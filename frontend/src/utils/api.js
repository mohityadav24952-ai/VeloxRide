import { t } from './i18n'

export const BASE_URL = (import.meta.env.VITE_BASE_URL || '').replace(/\/+$/, '')

// Riders and captains keep separate tokens, so one browser can hold both sessions.
const TOKEN_KEYS = { user: 'token', captain: 'captain-token', admin: 'admin-token' }
export const getToken = role => localStorage.getItem(TOKEN_KEYS[role])
export const setToken = (role, token) => localStorage.setItem(TOKEN_KEYS[role], token)
export const clearToken = role => localStorage.removeItem(TOKEN_KEYS[role])

// `status` is 0 when the server could not be reached at all.
export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export async function api(role, method, path, body, { signal } = {}) {
  const token = role && getToken(role)
  let response
  try {
    response = await fetch(BASE_URL + path, {
      method,
      signal,
      headers: {
        Accept: 'application/json',
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    })
  } catch (err) {
    if (err.name === 'AbortError') throw err
    throw new ApiError(t('Cannot reach the server. Check your internet connection.'), 0)
  }

  const data = await response.json().catch(() => undefined)
  if (!response.ok || data === undefined) {
    // A gateway page instead of JSON means the server itself is not up yet
    const status = data === undefined ? 0 : response.status
    throw new ApiError(t(data?.message || 'The server is not ready. Try again in a moment.'), status)
  }
  return data
}

let configRequest
export const getConfig = () => {
  configRequest ??= api(null, 'GET', '/config').catch(err => {
    configRequest = undefined
    throw err
  })
  return configRequest
}
