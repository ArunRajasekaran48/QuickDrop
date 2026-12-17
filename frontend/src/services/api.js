import axios from 'axios'
import { ACCESS_TOKEN_KEY, API_BASE_URL } from '../utils/constants'

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
})

api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem(ACCESS_TOKEN_KEY)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.errorMessage
      || error.response?.data?.message
      || (error.request
        ? 'Unable to reach QuickDrop. Check that the backend is running.'
        : error.message)

    const requestError = new Error(message)
    requestError.status = error.response?.status
    requestError.code = error.response?.data?.errorCode
    return Promise.reject(requestError)
  },
)

export const registerUser = async ({ displayName, email, password }) => {
  const response = await api.post('/auth/register', {
    displayName,
    email,
    password,
  })
  return response.data
}

export const loginUser = async ({ email, password }) => {
  const response = await api.post('/auth/login', {
    email,
    password,
  })
  return response.data
}

export const createSession = async () => {
  const response = await api.post('/sessions', {
    deviceType: getDeviceType(),
    userAgent: navigator.userAgent,
  })
  return response.data
}

export const getSessionInfo = async (roomCode) => {
  const response = await api.get(`/sessions/${encodeURIComponent(roomCode)}`)
  return response.data
}

export const joinSession = async (roomCode) => {
  const response = await api.post(
    `/sessions/${encodeURIComponent(roomCode)}/join`,
    {
      deviceType: getDeviceType(),
      userAgent: navigator.userAgent,
    },
  )
  return response.data
}

export const recordTransfer = async (sessionId, transfer) => {
  await api.post(`/sessions/${encodeURIComponent(sessionId)}/transfers`, transfer)
}

export const closeSession = async (sessionId) => {
  await api.delete(`/sessions/${encodeURIComponent(sessionId)}`)
}

function getDeviceType() {
  const userAgent = navigator.userAgent
  if (/tablet|ipad/i.test(userAgent)) {
    return 'TABLET'
  }
  if (/mobile|android|iphone/i.test(userAgent)) {
    return 'MOBILE'
  }
  return 'DESKTOP'
}

export default api
