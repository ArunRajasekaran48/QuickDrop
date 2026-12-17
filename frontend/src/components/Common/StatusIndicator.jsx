function getStatusLabel(status, peersJoined, maxPeers) {
  if (status === 'EXPIRED') {
    return 'Room expired'
  }
  if (status === 'CLOSED') {
    return 'Room closed'
  }
  if (status === 'CONNECTED') {
    return 'Peers connected'
  }
  if (peersJoined >= maxPeers) {
    return 'Both peers joined'
  }
  return 'Waiting for receiver'
}

function getStatusClass(status, peersJoined, maxPeers) {
  if (status === 'EXPIRED' || status === 'CLOSED') {
    return 'status-indicator status-inactive'
  }
  if (status === 'CONNECTED' || peersJoined >= maxPeers) {
    return 'status-indicator status-ready'
  }
  return 'status-indicator status-waiting'
}

function StatusIndicator({ status = 'WAITING', peersJoined = 0, maxPeers = 2 }) {
  return (
    <div className="status-summary" aria-live="polite">
      <div className={getStatusClass(status, peersJoined, maxPeers)}>
        <span className="status-dot" aria-hidden="true" />
        <span>{getStatusLabel(status, peersJoined, maxPeers)}</span>
      </div>
      <p className="peer-count">
        Peers joined: {peersJoined} / {maxPeers}
      </p>
    </div>
  )
}

export default StatusIndicator
