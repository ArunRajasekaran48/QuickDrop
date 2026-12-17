import { useState } from 'react'
import { closeSession } from '../../services/api'
import useSessionStore from '../../store/useSessionStore'

function SessionActions({ onClosed }) {
  const sessionId = useSessionStore((state) => state.activeSession?.sessionId)
  const clearActiveSession = useSessionStore((state) => state.clearActiveSession)
  const [isConfirming, setIsConfirming] = useState(false)
  const [isClosing, setIsClosing] = useState(false)
  const [error, setError] = useState('')

  const handleClose = async () => {
    if (!sessionId) {
      setError('There is no active room to close.')
      return
    }

    setError('')
    setIsClosing(true)
    try {
      await closeSession(sessionId)
      clearActiveSession()
      onClosed()
    } catch (requestError) {
      setError(requestError.message)
      setIsConfirming(false)
    } finally {
      setIsClosing(false)
    }
  }

  return (
    <div className="session-actions">
      {isConfirming ? (
        <div className="close-confirmation">
          <p>End this room for both participants?</p>
          <div className="close-confirmation-buttons">
            <button
              className="danger-button"
              type="button"
              onClick={handleClose}
              disabled={isClosing}
            >
              {isClosing ? 'Ending room...' : 'Yes, end room'}
            </button>
            <button
              className="secondary-button"
              type="button"
              onClick={() => setIsConfirming(false)}
              disabled={isClosing}
            >
              Keep room open
            </button>
          </div>
        </div>
      ) : (
        <button
          className="close-room-button"
          type="button"
          onClick={() => setIsConfirming(true)}
        >
          End sharing room
        </button>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  )
}

export default SessionActions
