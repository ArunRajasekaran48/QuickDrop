import { useCallback, useEffect, useRef } from 'react'
import useSessionStore from '../store/useSessionStore'
import { ICE_SERVERS, SIGNAL_MESSAGE_TYPES } from '../utils/constants'

function useWebRTC() {
  const sessionId = useSessionStore((state) => state.activeSession?.sessionId)
  const role = useSessionStore((state) => state.activeSession?.role)
  const sessionStatus = useSessionStore((state) => state.activeSession?.status)
  const remotePeer = useSessionStore((state) => state.remotePeer)
  const remotePeerId = remotePeer?.peerId
  const sendSignal = useSessionStore((state) => state.sendSignal)
  const setRemotePeer = useSessionStore((state) => state.setRemotePeer)
  const setPeerConnection = useSessionStore((state) => state.setPeerConnection)
  const setDataChannel = useSessionStore((state) => state.setDataChannel)
  const setPeerConnectionStatus = useSessionStore((state) => state.setPeerConnectionStatus)
  const addActivity = useSessionStore((state) => state.addActivity)

  const peerConnectionRef = useRef(null)
  const remotePeerIdRef = useRef(remotePeerId)
  const pendingCandidatesRef = useRef([])
  const offerCreatedRef = useRef(false)
  const lastConnectionStateRef = useRef('')

  const sendSignalMessage = useCallback((type, targetId, payload) => {
    const sent = sendSignal({ type, targetId, payload })
    if (!sent) {
      addActivity(`Could not send ${type} message: signaling is not connected.`, 'error')
    }
    return sent
  }, [addActivity, sendSignal])

  const attachDataChannel = useCallback((channel) => {
    channel.binaryType = 'arraybuffer'
    setDataChannel(channel)

    channel.onopen = () => {
      addActivity('WebRTC data channel is open.')
    }

    channel.onclose = () => {
      setDataChannel(null)
      addActivity('WebRTC data channel closed.', 'warning')
    }

    channel.onerror = () => {
      addActivity('WebRTC data channel encountered an error.', 'error')
    }

    channel.onmessage = (event) => {
      window.dispatchEvent(new CustomEvent('data-channel-message', {
        detail: event.data,
      }))
    }
  }, [addActivity, setDataChannel])

  const createPeerConnection = useCallback(() => {
    if (peerConnectionRef.current) {
      return peerConnectionRef.current
    }

    const connection = new RTCPeerConnection({ iceServers: ICE_SERVERS })
    peerConnectionRef.current = connection
    setPeerConnection(connection)
    setPeerConnectionStatus('new')
    addActivity('Creating WebRTC peer connection.')

    connection.onicecandidate = (event) => {
      if (!event.candidate) {
        return
      }

      const targetId = remotePeerIdRef.current
      if (!targetId) {
        addActivity('ICE candidate is ready, waiting for the other peer.', 'warning')
        return
      }

      sendSignalMessage(
        SIGNAL_MESSAGE_TYPES.ICE_CANDIDATE,
        targetId,
        event.candidate.toJSON(),
      )
    }

    connection.ondatachannel = (event) => {
      attachDataChannel(event.channel)
    }

    connection.onconnectionstatechange = () => {
      if (peerConnectionRef.current !== connection) {
        return
      }

      const state = connection.connectionState
      setPeerConnectionStatus(state)
      if (lastConnectionStateRef.current !== state) {
        addActivity(`Peer connection state: ${state}.`, state === 'failed' ? 'error' : 'info')
        lastConnectionStateRef.current = state
      }
    }

    connection.oniceconnectionstatechange = () => {
      if (peerConnectionRef.current === connection) {
        addActivity(`ICE connection state: ${connection.iceConnectionState}.`)
      }
    }

    return connection
  }, [
    addActivity,
    attachDataChannel,
    sendSignalMessage,
    setPeerConnection,
    setPeerConnectionStatus,
  ])

  const flushPendingCandidates = useCallback(async (connection) => {
    const candidates = pendingCandidatesRef.current
    pendingCandidatesRef.current = []

    for (const candidate of candidates) {
      await connection.addIceCandidate(new RTCIceCandidate(candidate))
    }
  }, [])

  const handleSignal = useCallback(async (event) => {
    const message = event.detail
    if (!message || !message.type) {
      return
    }

    try {
      if (message.type === SIGNAL_MESSAGE_TYPES.OFFER) {
        if (role !== 'RECEIVER' || !message.senderId) {
          return
        }

        setRemotePeer({ peerId: message.senderId })
        const connection = createPeerConnection()
        await connection.setRemoteDescription(new RTCSessionDescription(message.payload))
        await flushPendingCandidates(connection)

        const answer = await connection.createAnswer()
        await connection.setLocalDescription(answer)
        const answerSent = sendSignalMessage(
          SIGNAL_MESSAGE_TYPES.ANSWER,
          message.senderId,
          connection.localDescription.toJSON(),
        )
        if (answerSent) {
          addActivity('WebRTC answer sent to the sender.')
        }
        return
      }

      if (message.type === SIGNAL_MESSAGE_TYPES.ANSWER && role === 'SENDER') {
        const connection = peerConnectionRef.current
        if (!connection) {
          addActivity('Received an answer before the peer connection was ready.', 'error')
          return
        }

        await connection.setRemoteDescription(new RTCSessionDescription(message.payload))
        await flushPendingCandidates(connection)
        addActivity('WebRTC answer received.')
        return
      }

      if (message.type === SIGNAL_MESSAGE_TYPES.ICE_CANDIDATE) {
        if (!message.payload) {
          return
        }

        const connection = peerConnectionRef.current
        if (!connection || !connection.remoteDescription) {
          pendingCandidatesRef.current.push(message.payload)
          return
        }

        await connection.addIceCandidate(new RTCIceCandidate(message.payload))
      }
    } catch (error) {
      addActivity(`WebRTC signaling failed: ${error.message}`, 'error')
    }
  }, [
    addActivity,
    createPeerConnection,
    flushPendingCandidates,
    role,
    sendSignalMessage,
    setRemotePeer,
  ])

  useEffect(() => {
    remotePeerIdRef.current = remotePeerId
  }, [remotePeerId])

  useEffect(() => {
    window.addEventListener('webrtc-signal', handleSignal)
    return () => window.removeEventListener('webrtc-signal', handleSignal)
  }, [handleSignal])

  useEffect(() => {
    if (!sessionId || role !== 'SENDER' || !remotePeerId || offerCreatedRef.current) {
      return undefined
    }

    let isActive = true

    const createOffer = async () => {
      try {
        const connection = createPeerConnection()
        const channel = connection.createDataChannel('quickdrop-file-transfer', {
          ordered: true,
        })
        attachDataChannel(channel)

        const offer = await connection.createOffer()
        await connection.setLocalDescription(offer)
        if (!isActive) {
          return
        }

        const sent = sendSignalMessage(
          SIGNAL_MESSAGE_TYPES.OFFER,
          remotePeerId,
          connection.localDescription.toJSON(),
        )
        if (sent) {
          offerCreatedRef.current = true
          addActivity('WebRTC offer sent to the receiver.')
        }
      } catch (error) {
        addActivity(`Could not create WebRTC offer: ${error.message}`, 'error')
      }
    }

    void createOffer()

    return () => {
      isActive = false
    }
  }, [
    addActivity,
    attachDataChannel,
    createPeerConnection,
    remotePeerId,
    sendSignalMessage,
    sessionId,
    role,
  ])

  useEffect(() => {
    setPeerConnectionStatus('new')
    offerCreatedRef.current = false
    pendingCandidatesRef.current = []
    lastConnectionStateRef.current = ''

    return () => {
      const connection = peerConnectionRef.current
      peerConnectionRef.current = null
      if (connection) {
        connection.close()
        setPeerConnection(null)
        setDataChannel(null)
        setPeerConnectionStatus('closed')
      }
    }
  }, [sessionId, setDataChannel, setPeerConnection, setPeerConnectionStatus])

  useEffect(() => {
    if (sessionStatus !== 'EXPIRED' && sessionStatus !== 'CLOSED') {
      return
    }

    const connection = peerConnectionRef.current
    peerConnectionRef.current = null
    if (connection) {
      connection.close()
    }
    setPeerConnection(null)
    setDataChannel(null)
    setPeerConnectionStatus('closed')
  }, [sessionStatus, setDataChannel, setPeerConnection, setPeerConnectionStatus])
}

export default useWebRTC
