import useSessionStatus from '../../hooks/useSessionStatus'
import useSessionStore from '../../store/useSessionStore'
import LogViewer from './LogViewer'
import StatusIndicator from './StatusIndicator'

function SessionStatus() {
  const activeSession = useSessionStore((state) => state.activeSession)
  const activity = useSessionStore((state) => state.activity)
  const { statusError } = useSessionStatus()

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
