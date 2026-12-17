import { useEffect } from 'react'
import useSessionStore from '../store/useSessionStore'
import { SIGNAL_MESSAGE_TYPES } from '../utils/constants'

function buildWebSocketUrl(wsUrl, token) {
  const url = new URL(wsUrl)
  if (window.location.protocol === 'https:') {
    url.protocol = 'wss:'
  } else {
    url.protocol = 'ws:'
  }
  url.searchParams.set('token', token)
  return url.toString()
}

function useWebSocket() {
  const session = useSessionStore((state) => state.activeSession)
  const setWebSocket = useSessionStore((state) => state.setWebSocket)
  const clearWebSocket = useSessionStore((state) => state.clearWebSocket)
  const setSignalingStatus = useSessionStore((state) => state.setSignalingStatus)
  const setRemotePeer = useSessionStore((state) => state.setRemotePeer)
  const addActivity = useSessionStore((state) => state.addActivity)
  const sessionId = session?.sessionId
  const wsUrl = session?.wsUrl
  const token = session?.token
  const sessionStatus = session?.status
  const isSessionTerminal = sessionStatus === 'EXPIRED' || sessionStatus === 'CLOSED'

  useEffect(() => {
    if (!sessionId || !wsUrl || !token
        || isSessionTerminal) {
      if (isSessionTerminal) {
        setSignalingStatus('disconnected')
      }
      return undefined
    }

    let isCurrent = true
    let socket

    try {
      const url = buildWebSocketUrl(wsUrl, token)
      setSignalingStatus('connecting')
      addActivity('Connecting to the signaling server.')
      socket = new WebSocket(url)
      setWebSocket(socket)
    } catch (error) {
      setSignalingStatus('error')
      addActivity(`Could not start signaling: ${error.message}`, 'error')
      return undefined
    }

    socket.onopen = () => {
      if (!isCurrent) {
        return
      }
      setSignalingStatus('connected')
      addActivity('Signaling channel connected.')
    }

    socket.onmessage = (event) => {
      if (!isCurrent) {
        return
      }

      let message
      try {
        message = JSON.parse(event.data)
      } catch {
        addActivity('Received an unreadable signaling message.', 'error')
        return
      }

      if (message.sessionId && message.sessionId !== sessionId) {
        addActivity('Ignored a signaling message for another room.', 'warning')
        return
      }

      if (message.type === SIGNAL_MESSAGE_TYPES.PEER_JOINED) {
        const peer = {
          peerId: message.senderId,
          deviceType: message.payload,
        }
        setRemotePeer(peer)
        addActivity(`Peer joined the room${peer.deviceType ? ` from ${peer.deviceType.toLowerCase()}` : ''}.`)
        return
      }

      if (message.type === SIGNAL_MESSAGE_TYPES.PEER_DISCONNECTED) {
        setRemotePeer(null)
        addActivity('The other peer disconnected.', 'warning')
        return
      }

      if (message.type === SIGNAL_MESSAGE_TYPES.ERROR || message.code) {
        addActivity(message.message || 'The signaling server reported an error.', 'error')
        return
      }

      window.dispatchEvent(new CustomEvent('webrtc-signal', { detail: message }))
    }

    socket.onerror = () => {
      if (!isCurrent) {
        return
      }
      setSignalingStatus('error')
      addActivity('The signaling connection encountered an error.', 'error')
    }

    socket.onclose = (event) => {
      if (!isCurrent) {
        return
      }

      setSignalingStatus('disconnected')
      if (event.code !== 1000) {
        addActivity(`Signaling connection closed unexpectedly (code ${event.code}).`, 'error')
      } else {
        addActivity('Signaling channel disconnected.', 'warning')
      }
      setRemotePeer(null)
    }

    return () => {
      isCurrent = false
      clearWebSocket(socket)
      if (socket.readyState === WebSocket.CONNECTING
          || socket.readyState === WebSocket.OPEN) {
        socket.close(1000, 'Signaling view closed')
      }
    }
  }, [
    addActivity,
    clearWebSocket,
    isSessionTerminal,
    sessionId,
    setRemotePeer,
    setSignalingStatus,
    setWebSocket,
    token,
    wsUrl,
  ])
}

export default useWebSocket
