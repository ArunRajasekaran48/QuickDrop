import { useEffect, useRef, useState } from 'react'
import { getSessionInfo } from '../services/api'
import useSessionStore from '../store/useSessionStore'

const STATUS_REFRESH_INTERVAL_MS = 3000

function useSessionStatus() {
  const roomCode = useSessionStore((state) => state.activeSession?.roomCode)
  const updateSessionInfo = useSessionStore((state) => state.updateSessionInfo)
  const addActivity = useSessionStore((state) => state.addActivity)
  const [statusError, setStatusError] = useState('')
  const previousSnapshot = useRef(null)
  const lastError = useRef('')

  useEffect(() => {
    if (!roomCode) {
      return undefined
    }

    let isActive = true
    let timeoutId

    const refreshStatus = async () => {
      try {
        const info = await getSessionInfo(roomCode)
        if (!isActive) {
          return
        }

        setStatusError('')
        lastError.current = ''
        updateSessionInfo(info)

        const snapshot = `${info.status}:${info.peersConnected}/${info.maxPeers}`
        if (previousSnapshot.current !== snapshot) {
          const message = previousSnapshot.current
            ? `Room status updated: ${info.status}, ${info.peersConnected}/${info.maxPeers} peers joined.`
            : `Room status: ${info.status}, ${info.peersConnected}/${info.maxPeers} peers joined.`
          addActivity(message)
          previousSnapshot.current = snapshot
        }
      } catch (error) {
        if (!isActive) {
          return
        }

        setStatusError(error.message)
        if (lastError.current !== error.message) {
          addActivity(`Could not refresh room status: ${error.message}`, 'error')
          lastError.current = error.message
        }
      } finally {
        if (isActive) {
          timeoutId = window.setTimeout(refreshStatus, STATUS_REFRESH_INTERVAL_MS)
        }
      }
    }

    previousSnapshot.current = null
    lastError.current = ''
    void refreshStatus()

    return () => {
      isActive = false
      window.clearTimeout(timeoutId)
    }
  }, [addActivity, roomCode, updateSessionInfo])

  return { statusError }
}

export default useSessionStatus
