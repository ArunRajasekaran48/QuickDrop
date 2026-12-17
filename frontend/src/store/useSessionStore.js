import { create } from 'zustand'

const useSessionStore = create((set) => ({
  activeSession: null,
  activity: [],
  setActiveSession: (activeSession) => set((state) => ({
    activeSession,
    activity: state.activeSession?.sessionId === activeSession?.sessionId
      ? state.activity
      : [],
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
  clearActiveSession: () => set({ activeSession: null, activity: [] }),
}))

export default useSessionStore
