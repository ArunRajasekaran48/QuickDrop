import { formatBytes } from '../../utils/helpers'

function FileReceiver({ transfer, onDownload }) {
  if (transfer.direction !== 'receive' || !transfer.fileName) {
    return null
  }

  return (
    <section className="received-file" aria-labelledby="received-file-title">
      <div className="received-file-copy">
        <p className="result-label">RECEIVED FILE</p>
        <h3 id="received-file-title">{transfer.fileName}</h3>
        <p>{formatBytes(transfer.fileSize || 0)}</p>
      </div>
      {transfer.status === 'complete' && (
        <button className="primary-button download-button" type="button" onClick={onDownload}>
          Download file
        </button>
      )}
    </section>
  )
}

export default FileReceiver
