import useSessionStatus from '../../hooks/useSessionStatus'
import useWebSocket from '../../hooks/useWebSocket'
import useWebRTC from '../../hooks/useWebRTC'
import useSessionStore from '../../store/useSessionStore'
import LogViewer from './LogViewer'
import StatusIndicator from './StatusIndicator'

function SessionStatus() {
  const activeSession = useSessionStore((state) => state.activeSession)
  const activity = useSessionStore((state) => state.activity)
  const signalingStatus = useSessionStore((state) => state.signalingStatus)
  const peerConnectionStatus = useSessionStore((state) => state.peerConnectionStatus)
  const { statusError } = useSessionStatus()
  useWebSocket()
  useWebRTC()

  if (!activeSession) {
    return null
  }

  return (
    <div className="live-session-status">
      <StatusIndicator
        status={activeSession.status}
        peersJoined={activeSession.peersConnected}
        maxPeers={activeSession.maxPeers}
      />
      <div className={`signaling-summary signaling-${signalingStatus}`} aria-live="polite">
        <span className="signaling-dot" aria-hidden="true" />
        <span>
          Signaling: {signalingStatus === 'connected'
            ? 'connected'
            : signalingStatus === 'connecting'
              ? 'connecting'
              : signalingStatus === 'error'
                ? 'connection error'
                : 'disconnected'}
        </span>
      </div>
      <div className={`signaling-summary peer-connection-summary peer-${peerConnectionStatus}`} aria-live="polite">
        <span className="signaling-dot" aria-hidden="true" />
        <span>
          Peer connection: {peerConnectionStatus}
        </span>
      </div>
      {statusError && (
        <p className="status-refresh-error" role="status">
          Status refresh issue: {statusError}
        </p>
      )}
      <LogViewer activity={activity} />
    </div>
  )
}

export default SessionStatus
