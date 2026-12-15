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

    return Promise.reject(new Error(message))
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

export default api
