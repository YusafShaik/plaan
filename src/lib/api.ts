const API_BASE_URL = '/api/v1'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

let inFlightRefresh: Promise<string | null> | null = null

async function silentRefreshToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem('plaan_refresh_token')
  if (!refreshToken) return null

  if (!inFlightRefresh) {
    inFlightRefresh = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ refreshToken }),
        })
        const payload = await res.json().catch(() => null)
        if (!res.ok || !payload?.data?.accessToken) {
          return null
        }
        const data = payload.data
        localStorage.setItem('plaan_token', data.accessToken)
        if (data.refreshToken) {
          localStorage.setItem('plaan_refresh_token', data.refreshToken)
        }
        if (data.user) {
          localStorage.setItem('plaan_user', JSON.stringify(data.user))
        }
        return data.accessToken as string
      } catch {
        return null
      } finally {
        inFlightRefresh = null
      }
    })()
  }
  return inFlightRefresh
}

function clearSessionAndNotify() {
  localStorage.removeItem('plaan_token')
  localStorage.removeItem('plaan_refresh_token')
  localStorage.removeItem('plaan_user')
  localStorage.removeItem('plaan_org')
  localStorage.removeItem('plaan_org_config')
  localStorage.removeItem('plaan_kiosk_offline_queue')
  window.dispatchEvent(new Event('plaan_auth_expired'))
}

export async function apiClient<T>(
  endpoint: string,
  options: RequestInit = {},
  isRetry = false
): Promise<T> {
  const isPublic = endpoint.startsWith('/public/')
  const token = isPublic ? null : localStorage.getItem('plaan_token')

  const headers = new Headers(options.headers || {})
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  headers.set('Accept', 'application/json')

  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    })
  } catch {
    throw new Error('Unable to connect to the server. Please try again shortly.')
  }

  const isAuthPublic =
    isPublic || endpoint.startsWith('/auth/login') ||
    endpoint.startsWith('/auth/refresh') ||
    endpoint.startsWith('/auth/logout') ||
    endpoint.startsWith('/auth/signup') ||
    endpoint.startsWith('/auth/forgot-password') ||
    endpoint.startsWith('/auth/reset-password')

  if (response.status === 401 && !isRetry && !isAuthPublic) {
    const newToken = await silentRefreshToken()
    if (newToken) {
      return apiClient<T>(endpoint, options, true)
    }
    clearSessionAndNotify()
    throw new ApiError('Your session has expired. Please log in again.', 401)
  }

  const payload = await response.json().catch(() => null)

  if (!response.ok) {
    if (response.status === 401) {
      if (!isAuthPublic) clearSessionAndNotify()
      throw new ApiError(payload?.message || 'Invalid email or password.', 401)
    }
    if (response.status === 403) {
      throw new ApiError('Access denied. You do not have permission to perform this action.', 403)
    }
    if (response.status === 404) {
      throw new ApiError('The requested resource could not be found.', 404)
    }
    if (response.status === 429) {
      throw new ApiError('Too many requests. Please wait a moment and try again.', 429)
    }
    if (response.status >= 500) {
      throw new ApiError('Service is temporarily unavailable. Please try again later.', response.status)
    }

    const safeMessage =
      typeof payload?.message === 'string'
        ? payload.message
        : 'Unable to process your request. Please try again.'

    throw new ApiError(safeMessage, response.status)
  }

  return payload && typeof payload === 'object' && 'data' in payload ? payload.data : payload
}
