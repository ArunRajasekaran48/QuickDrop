import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getSessionInfo, joinSession } from '../../services/api'
import useSessionStore from '../../store/useSessionStore'
import SessionStatus from '../Common/SessionStatus'
import SessionActions from '../Common/SessionActions'
import FileReceiver from './FileReceiver'
import TransferProgress from '../Common/TransferProgress'
import useFileTransfer from '../../hooks/useFileTransfer'

function SessionJoiner() {
  const [searchParams] = useSearchParams()
  const activeSession = useSessionStore((state) => state.activeSession)
  const setActiveSession = useSessionStore((state) => state.setActiveSession)
  const addActivity = useSessionStore((state) => state.addActivity)
  const { downloadFile, fileTransfer } = useFileTransfer()
  const [roomCode, setRoomCode] = useState(
    () => (searchParams.get('roomCode') || '').toUpperCase(),
  )
  const [error, setError] = useState('')
  const [isJoining, setIsJoining] = useState(false)
  const [closeMessage, setCloseMessage] = useState('')

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setIsJoining(true)
    const normalizedCode = roomCode.trim().toUpperCase()

    try {
      const sessionInfo = await getSessionInfo(normalizedCode)
      if (!sessionInfo.canJoin) {
        throw new Error('This room is no longer available to join.')
      }

      const peer = await joinSession(normalizedCode)
      setActiveSession({
        ...sessionInfo,
        ...peer,
        peersConnected: Math.min(
          (sessionInfo.peersConnected || 0) + 1,
          sessionInfo.maxPeers || 2,
        ),
        canJoin: false,
        roomCode: normalizedCode,
        role: 'RECEIVER',
      })
      addActivity('You joined the room as the receiver.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsJoining(false)
    }
  }

  return (
    <section className="session-panel" aria-labelledby="join-session-title">
      <p className="eyebrow">RECEIVE A FILE</p>
      <h2 id="join-session-title">Join a sharing room</h2>
      <p className="session-description">
        Enter the room code shared by the sender, or scan their QR code.
      </p>

      {activeSession?.role === 'RECEIVER' ? (
        <div className="session-result" aria-live="polite">
          <p className="result-label">CONNECTED TO ROOM</p>
          <div className="room-code">{activeSession.roomCode}</div>
          <p className="success-note">
            You joined the room. Keep this page open while the sender connects.
          </p>
          <SessionStatus />
          <SessionActions onClosed={() => setCloseMessage('You left and closed the sharing room.')} />
          <div className="transfer-tools">
            <TransferProgress transfer={fileTransfer} />
            <FileReceiver
              transfer={fileTransfer}
              onDownload={downloadFile}
            />
          </div>
        </div>
      ) : (
        <>
          {closeMessage && <p className="success-note">{closeMessage}</p>}
          <form className="auth-form join-form" onSubmit={handleSubmit}>
            <label htmlFor="room-code">Room code</label>
            <input
              autoComplete="off"
              autoCapitalize="characters"
              id="room-code"
              name="roomCode"
              type="text"
              value={roomCode}
              onChange={(event) => setRoomCode(event.target.value.toUpperCase())}
              maxLength={32}
              placeholder="Enter room code"
              required
            />

            {error && <p className="form-error" role="alert">{error}</p>}

            <button className="primary-button" type="submit" disabled={isJoining}>
              {isJoining ? 'Checking room...' : 'Join room'}
            </button>
          </form>
        </>
      )}
    </section>
  )
}

export default SessionJoiner
