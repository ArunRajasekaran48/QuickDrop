function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function LogViewer({ activity }) {
  return (
    <section className="activity-panel" aria-labelledby="activity-title">
      <div className="activity-heading">
        <h3 id="activity-title">Room activity</h3>
        <span>{activity.length} {activity.length === 1 ? 'update' : 'updates'}</span>
      </div>
      {activity.length === 0 ? (
        <p className="empty-activity">Room updates will appear here.</p>
      ) : (
        <ol className="activity-list" aria-live="polite">
          {activity.map((entry) => (
            <li className={`activity-entry activity-${entry.level}`} key={entry.id}>
              <time dateTime={entry.timestamp}>{formatTime(entry.timestamp)}</time>
              <span>{entry.message}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

export default LogViewer
