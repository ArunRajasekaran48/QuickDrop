import { QRCodeSVG } from 'qrcode.react'

function QRCodeDisplay({ roomCode }) {
  const receiverUrl = new URL('/receiver', window.location.origin)
  receiverUrl.searchParams.set('roomCode', roomCode)

  return (
    <div className="qr-card">
      <QRCodeSVG
        value={receiverUrl.toString()}
        size={176}
        level="M"
        title={`QuickDrop room ${roomCode}`}
      />
      <p>Scan with the device that will receive the file.</p>
    </div>
  )
}

export default QRCodeDisplay
