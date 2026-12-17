import { create } from 'zustand'

const useSessionStore = create((set) => ({
  activeSession: null,
  activity: [],
  signalingStatus: 'disconnected',
  webSocket: null,
  remotePeer: null,
  peerConnection: null,
  dataChannel: null,
  peerConnectionStatus: 'new',
  fileTransfer: { status: 'idle' },
  setActiveSession: (activeSession) => set((state) => ({
    activeSession,
    activity: state.activeSession?.sessionId === activeSession?.sessionId
      ? state.activity
      : [],
    signalingStatus: 'disconnected',
    webSocket: null,
    remotePeer: null,
    peerConnection: null,
    dataChannel: null,
    peerConnectionStatus: 'new',
    fileTransfer: { status: 'idle' },
  })),
  updateSessionInfo: (sessionInfo) => set((state) => ({
    activeSession: state.activeSession
      ? { ...state.activeSession, ...sessionInfo }
      : null,
  })),
  addActivity: (message, level = 'info') => set((state) => ({
    activity: [
      {
        id: `${Date.now()}-${state.activity.length}`,
        message,
        level,
        timestamp: new Date().toISOString(),
      },
      ...state.activity,
    ].slice(0, 20),
  })),
  setSignalingStatus: (signalingStatus) => set({ signalingStatus }),
  setWebSocket: (webSocket) => set({ webSocket }),
  clearWebSocket: (webSocket) => set((state) => (
    state.webSocket === webSocket
      ? { webSocket: null }
      : state
  )),
  setRemotePeer: (remotePeer) => set({ remotePeer }),
  setPeerConnection: (peerConnection) => set({ peerConnection }),
  setDataChannel: (dataChannel) => set({ dataChannel }),
  setPeerConnectionStatus: (peerConnectionStatus) => set({ peerConnectionStatus }),
  setFileTransfer: (fileTransfer) => set({ fileTransfer }),
  updateFileTransfer: (changes) => set((state) => ({
    fileTransfer: { ...state.fileTransfer, ...changes },
  })),
  sendSignal: (message) => {
    const socket = useSessionStore.getState().webSocket
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      return false
    }

    socket.send(JSON.stringify(message))
    return true
  },
  clearActiveSession: () => set({
    activeSession: null,
    activity: [],
    signalingStatus: 'disconnected',
    webSocket: null,
    remotePeer: null,
    peerConnection: null,
    dataChannel: null,
    peerConnectionStatus: 'new',
    fileTransfer: { status: 'idle' },
  }),
}))

export default useSessionStore
