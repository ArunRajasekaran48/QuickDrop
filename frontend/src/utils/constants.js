export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1'

export const ACCESS_TOKEN_KEY = 'quickdrop.accessToken'
export const REFRESH_TOKEN_KEY = 'quickdrop.refreshToken'
export const USER_ID_KEY = 'quickdrop.userId'
export const USER_EMAIL_KEY = 'quickdrop.email'
export const USER_DISPLAY_NAME_KEY = 'quickdrop.displayName'

export const SIGNAL_MESSAGE_TYPES = Object.freeze({
  OFFER: 'OFFER',
  ANSWER: 'ANSWER',
  ICE_CANDIDATE: 'ICE_CANDIDATE',
  PEER_JOINED: 'PEER_JOINED',
  PEER_DISCONNECTED: 'PEER_DISCONNECTED',
  ERROR: 'ERROR',
})

export const FILE_MESSAGE_TYPES = Object.freeze({
  METADATA: 'FILE_METADATA',
  COMPLETE: 'FILE_COMPLETE',
})

export const FILE_CHUNK_SIZE = 64 * 1024

export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
]
