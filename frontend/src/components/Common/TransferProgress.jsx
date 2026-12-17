import { formatBytes } from '../../utils/helpers'

function TransferProgress({ transfer }) {
  if (!transfer || transfer.status === 'idle') {
    return null
  }

  const isActive = transfer.status === 'sending' || transfer.status === 'receiving'
  const direction = transfer.direction === 'send' ? 'Sending' : 'Receiving'
  const speed = transfer.speed > 0
    ? `${formatBytes(transfer.speed)}/s`
    : 'Calculating...'

  return (
    <section className="transfer-progress" aria-live="polite">
      <div className="transfer-progress-heading">
        <div>
          <p className="result-label">
            {isActive ? `${direction.toUpperCase()} FILE` : `TRANSFER ${transfer.status.toUpperCase()}`}
          </p>
          <h3>{transfer.fileName || 'File transfer'}</h3>
        </div>
        {isActive && <span className="transfer-percent">{transfer.progress || 0}%</span>}
      </div>

      {isActive && (
        <>
          <progress
            className="transfer-progress-bar"
            value={transfer.progress || 0}
            max="100"
            aria-label={`${direction} file progress`}
          />
          <div className="transfer-progress-details">
            <span>
              {formatBytes(transfer.bytesTransferred || 0)} of {formatBytes(transfer.fileSize || 0)}
            </span>
            <span>{speed}</span>
          </div>
        </>
      )}

      {transfer.status === 'complete' && (
        <p className="success-note">
          {transfer.direction === 'send' ? 'File sent successfully.' : 'File received and verified.'}
        </p>
      )}

      {transfer.status === 'error' && (
        <p className="form-error" role="alert">{transfer.error}</p>
      )}

      {transfer.historyError && (
        <p className="status-refresh-error" role="status">
          Transfer completed, but history could not be saved: {transfer.historyError}
        </p>
      )}
    </section>
  )
}

export default TransferProgress
