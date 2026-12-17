import { useState } from 'react'
import { createSession, joinSession } from '../../services/api'
import useSessionStore from '../../store/useSessionStore'
import SessionStatus from '../Common/SessionStatus'
import SessionActions from '../Common/SessionActions'
import TransferProgress from '../Common/TransferProgress'
import useFileTransfer from '../../hooks/useFileTransfer'
import FileSelector from './FileSelector'
import QRCodeDisplay from './QRCodeDisplay'

function SessionCreator() {
  const activeSession = useSessionStore((state) => state.activeSession)
  const dataChannel = useSessionStore((state) => state.dataChannel)
  const peerConnectionStatus = useSessionStore((state) => state.peerConnectionStatus)
  const setActiveSession = useSessionStore((state) => state.setActiveSession)
  const addActivity = useSessionStore((state) => state.addActivity)
  const { sendFile, fileTransfer } = useFileTransfer()
  const [error, setError] = useState('')
  const [isCreating, setIsCreating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [closeMessage, setCloseMessage] = useState('')

  const handleCreate = async () => {
    setError('')
    setCopied(false)
    setIsCreating(true)

    try {
      const created = activeSession?.role === 'SENDER'
        ? activeSession
        : await createSession()

      if (!activeSession || activeSession.role !== 'SENDER') {
        setActiveSession({
          ...created,
          status: 'WAITING',
          peersConnected: 1,
          maxPeers: 2,
          canJoin: true,
          role: 'SENDER',
        })
      }

      const peer = await joinSession(created.roomCode)
      setActiveSession({
        ...created,
        ...peer,
        status: 'WAITING',
        peersConnected: 1,
        maxPeers: 2,
        canJoin: true,
        role: 'SENDER',
      })
      addActivity('You created the room and joined as the sender.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setIsCreating(false)
    }
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeSession.roomCode)
      setCopied(true)
    } catch {
      setError('Could not copy the room code. Select and copy it manually.')
    }
  }

  return (
    <section className="session-panel" aria-labelledby="create-session-title">
      <p className="eyebrow">SEND A FILE</p>
      <h2 id="create-session-title">Create a sharing room</h2>
      <p className="session-description">
        Start a room, then share its code or QR with the person receiving your file.
      </p>

      {activeSession?.role !== 'SENDER' ? (
        <>
          {closeMessage && <p className="success-note">{closeMessage}</p>}
          <button
            className="primary-button session-submit"
            type="button"
            onClick={handleCreate}
            disabled={isCreating}
          >
            {isCreating ? 'Creating your room...' : 'Create sharing room'}
          </button>
        </>
      ) : (
        <div className="session-result" aria-live="polite">
          <p className="result-label">YOUR ROOM CODE</p>
          <div className="room-code">{activeSession.roomCode}</div>
          <button className="copy-button" type="button" onClick={handleCopy}>
            {copied ? 'Copied' : 'Copy room code'}
          </button>
          {!activeSession.token && (
            <button
              className="secondary-button retry-session"
              type="button"
              onClick={handleCreate}
              disabled={isCreating}
            >
              {isCreating ? 'Connecting...' : 'Retry sender connection'}
            </button>
          )}
          {activeSession.expiresAt && (
            <p className="expiry-note">
              This room expires at {new Date(activeSession.expiresAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}.
            </p>
          )}
          <QRCodeDisplay roomCode={activeSession.roomCode} />
          <SessionStatus />
          <SessionActions onClosed={() => setCloseMessage('Your sharing room was closed.')} />
          <div className="transfer-tools">
            <FileSelector
              onSend={sendFile}
              isReady={dataChannel?.readyState === 'open'
                && peerConnectionStatus === 'connected'
                && activeSession.status !== 'EXPIRED'
                && activeSession.status !== 'CLOSED'}
              isSending={fileTransfer.status === 'sending'}
            />
            <TransferProgress transfer={fileTransfer} />
          </div>
        </div>
      )}

      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  )
}

export default SessionCreator
