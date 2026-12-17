import { create } from 'zustand'

const useSessionStore = create((set) => ({
  activeSession: null,
  setActiveSession: (activeSession) => set({ activeSession }),
  clearActiveSession: () => set({ activeSession: null }),
}))

export default useSessionStore
