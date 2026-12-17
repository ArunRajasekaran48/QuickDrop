function FileSelector({ onSend, isReady, isSending }) {
  const handleChange = (event) => {
    const file = event.target.files?.[0]
    if (file) {
      void onSend(file)
      event.target.value = ''
    }
  }

  return (
    <section className="file-selector" aria-labelledby="file-selector-title">
      <h3 id="file-selector-title">Choose a file</h3>
      <p className="file-selector-hint">
        {isReady
          ? 'Your file will be sent directly to the connected device.'
          : 'Connect the receiver first to enable file sharing.'}
      </p>
      <input
        className="file-input"
        id="quickdrop-file"
        type="file"
        onChange={handleChange}
        disabled={!isReady || isSending}
        aria-describedby="file-selector-hint"
      />
      <label
        className={`file-picker-button${!isReady || isSending ? ' file-picker-disabled' : ''}`}
        htmlFor="quickdrop-file"
        aria-disabled={!isReady || isSending}
      >
        {isSending ? 'Sending file...' : 'Select file'}
      </label>
      <span className="file-selector-hint" id="file-selector-hint">
        Files remain on your device and travel directly to the receiver.
      </span>
    </section>
  )
}

export default FileSelector
