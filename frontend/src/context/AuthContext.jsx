import { useCallback, useMemo, useState } from 'react'
import { AuthContext } from './authContext'
import { loginUser, registerUser } from '../services/api'
import {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  USER_DISPLAY_NAME_KEY,
  USER_EMAIL_KEY,
  USER_ID_KEY,
} from '../utils/constants'

function readStoredUser() {
  const userId = sessionStorage.getItem(USER_ID_KEY)
  const email = sessionStorage.getItem(USER_EMAIL_KEY)
  const displayName = sessionStorage.getItem(USER_DISPLAY_NAME_KEY)

  if (!userId || !email || !displayName) {
    return null
  }

  return { userId, email, displayName }
}

function storeAuthResponse(authResponse) {
  if (!authResponse?.token || !authResponse?.refreshToken
      || !authResponse?.userId || !authResponse?.email
      || !authResponse?.displayName) {
    throw new Error('The server returned an incomplete authentication response.')
  }

  sessionStorage.setItem(ACCESS_TOKEN_KEY, authResponse.token)
  sessionStorage.setItem(REFRESH_TOKEN_KEY, authResponse.refreshToken)
  sessionStorage.setItem(USER_ID_KEY, authResponse.userId)
  sessionStorage.setItem(USER_EMAIL_KEY, authResponse.email)
  sessionStorage.setItem(USER_DISPLAY_NAME_KEY, authResponse.displayName)

  return {
    userId: authResponse.userId,
    email: authResponse.email,
    displayName: authResponse.displayName,
  }
}

function clearStoredAuth() {
  sessionStorage.removeItem(ACCESS_TOKEN_KEY)
  sessionStorage.removeItem(REFRESH_TOKEN_KEY)
  sessionStorage.removeItem(USER_ID_KEY)
  sessionStorage.removeItem(USER_EMAIL_KEY)
  sessionStorage.removeItem(USER_DISPLAY_NAME_KEY)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser)
  const [accessToken, setAccessToken] = useState(
    () => sessionStorage.getItem(ACCESS_TOKEN_KEY),
  )

  const acceptAuthResponse = useCallback((authResponse) => {
    const authenticatedUser = storeAuthResponse(authResponse)
    setUser(authenticatedUser)
    setAccessToken(authResponse.token)
  }, [])

  const register = useCallback(async (credentials) => {
    const authResponse = await registerUser(credentials)
    acceptAuthResponse(authResponse)
  }, [acceptAuthResponse])

  const login = useCallback(async (credentials) => {
    const authResponse = await loginUser(credentials)
    acceptAuthResponse(authResponse)
  }, [acceptAuthResponse])

  const logout = useCallback(() => {
    clearStoredAuth()
    setUser(null)
    setAccessToken(null)
  }, [])

  const value = useMemo(() => ({
    user,
    isAuthenticated: Boolean(accessToken && user),
    login,
    register,
    logout,
  }), [accessToken, login, logout, register, user])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
