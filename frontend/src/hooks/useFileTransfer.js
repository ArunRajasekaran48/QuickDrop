import { useCallback, useEffect, useRef } from 'react'
import useSessionStore from '../store/useSessionStore'
import { recordTransfer } from '../services/api'
import {
  FILE_CHUNK_SIZE,
  FILE_MESSAGE_TYPES,
} from '../utils/constants'
import {
  calculateTransferSpeed,
  formatBytes,
} from '../utils/helpers'

const BUFFER_HIGH_WATER_MARK = 1024 * 1024
const BUFFER_LOW_WATER_MARK = 256 * 1024

function waitForBufferLow(dataChannel) {
  if (dataChannel.readyState !== 'open') {
    return Promise.reject(new Error('Data channel closed during transfer.'))
  }
  if (dataChannel.bufferedAmount <= BUFFER_LOW_WATER_MARK) {
    return Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      dataChannel.removeEventListener('bufferedamountlow', handleLow)
      dataChannel.removeEventListener('close', handleClose)
    }

    const handleLow = () => {
      cleanup()
      resolve()
    }

    const handleClose = () => {
      cleanup()
      reject(new Error('Data channel closed during transfer.'))
    }

    dataChannel.bufferedAmountLowThreshold = BUFFER_LOW_WATER_MARK
    dataChannel.addEventListener('bufferedamountlow', handleLow)
    dataChannel.addEventListener('close', handleClose)

    if (dataChannel.bufferedAmount <= BUFFER_LOW_WATER_MARK) {
      handleLow()
    }
  })
}

function useFileTransfer() {
  const dataChannel = useSessionStore((state) => state.dataChannel)
  const sessionId = useSessionStore((state) => state.activeSession?.sessionId)
  const role = useSessionStore((state) => state.activeSession?.role)
  const fileTransfer = useSessionStore((state) => state.fileTransfer)
  const setFileTransfer = useSessionStore((state) => state.setFileTransfer)
  const updateFileTransfer = useSessionStore((state) => state.updateFileTransfer)
  const addActivity = useSessionStore((state) => state.addActivity)

  const receivedChunksRef = useRef([])
  const receivedMetadataRef = useRef(null)
  const receivedBytesRef = useRef(0)
  const transferStartRef = useRef(0)
  const lastProgressUpdateRef = useRef(0)

  const sendFile = useCallback(async (file) => {
    if (!file) {
      return
    }
    if (file.name.length > 255) {
      setFileTransfer({
        status: 'error',
        direction: 'send',
        fileName: file.name,
        error: 'The file name must be 255 characters or fewer.',
      })
      return
    }
    if (!dataChannel || dataChannel.readyState !== 'open') {
      setFileTransfer({
        status: 'error',
        direction: 'send',
        error: 'The peer connection is not ready yet.',
      })
      return
    }

    const totalChunks = Math.ceil(file.size / FILE_CHUNK_SIZE)
    const mimeType = file.type && file.type.length <= 100
      ? file.type
      : 'application/octet-stream'
    const startTime = Date.now()
    transferStartRef.current = startTime
    lastProgressUpdateRef.current = 0
    setFileTransfer({
      status: 'sending',
      direction: 'send',
      fileName: file.name,
      fileSize: file.size,
      progress: 0,
      bytesTransferred: 0,
      speed: 0,
    })
    addActivity(`Starting transfer of ${file.name} (${formatBytes(file.size)}).`)

    try {
      dataChannel.send(JSON.stringify({
        type: FILE_MESSAGE_TYPES.METADATA,
        name: file.name,
        size: file.size,
        mimeType,
        totalChunks,
      }))

      let bytesTransferred = 0
      while (bytesTransferred < file.size) {
        if (dataChannel.readyState !== 'open') {
          throw new Error('Data channel closed during transfer.')
        }
        if (dataChannel.bufferedAmount >= BUFFER_HIGH_WATER_MARK) {
          await waitForBufferLow(dataChannel)
        }

        const nextChunk = file.slice(
          bytesTransferred,
          bytesTransferred + FILE_CHUNK_SIZE,
        )
        const chunk = await nextChunk.arrayBuffer()

        if (dataChannel.readyState !== 'open') {
          throw new Error('Data channel closed during transfer.')
        }
        dataChannel.send(chunk)
        bytesTransferred += chunk.byteLength

        const now = Date.now()
        if (now - lastProgressUpdateRef.current >= 100 || bytesTransferred === file.size) {
          updateFileTransfer({
            bytesTransferred,
            progress: file.size === 0
              ? 100
              : Math.round(bytesTransferred / file.size * 100),
            speed: calculateTransferSpeed(bytesTransferred, now - startTime),
          })
          lastProgressUpdateRef.current = now
        }
      }

      if (dataChannel.readyState !== 'open') {
        throw new Error('Data channel closed before transfer completion.')
      }
      dataChannel.send(JSON.stringify({ type: FILE_MESSAGE_TYPES.COMPLETE }))

      const duration = Math.max(Date.now() - startTime, 1)
      setFileTransfer({
        status: 'complete',
        direction: 'send',
        fileName: file.name,
        fileSize: file.size,
        bytesTransferred: file.size,
        progress: 100,
        speed: calculateTransferSpeed(file.size, duration),
      })
      addActivity(`File sent: ${file.name} (${formatBytes(file.size)}).`)
    } catch (error) {
      setFileTransfer({
        status: 'error',
        direction: 'send',
        fileName: file.name,
        fileSize: file.size,
        error: error.message,
      })
      addActivity(`File transfer failed: ${error.message}`, 'error')
    }
  }, [addActivity, dataChannel, setFileTransfer, updateFileTransfer])

  const finishReceiving = useCallback(async () => {
    const metadata = receivedMetadataRef.current
    if (!metadata || !transferStartRef.current) {
      const error = 'Received a completion message without file metadata.'
      setFileTransfer({ status: 'error', direction: 'receive', error })
      addActivity(error, 'error')
      return
    }

    if (receivedBytesRef.current !== metadata.size
        || receivedChunksRef.current.length !== metadata.totalChunks) {
      const error = `File verification failed: received ${formatBytes(receivedBytesRef.current)} of ${formatBytes(metadata.size)}.`
      setFileTransfer({
        status: 'error',
        direction: 'receive',
        fileName: metadata.name,
        fileSize: metadata.size,
        bytesTransferred: receivedBytesRef.current,
        error,
      })
      addActivity(error, 'error')
      return
    }

    const elapsedMilliseconds = Math.max(Date.now() - transferStartRef.current, 1)
    const blob = new Blob(receivedChunksRef.current, {
      type: metadata.mimeType || 'application/octet-stream',
    })
    const completedTransfer = {
      status: 'complete',
      direction: 'receive',
      fileName: metadata.name,
      fileSize: metadata.size,
      mimeType: metadata.mimeType,
      bytesTransferred: metadata.size,
      progress: 100,
      speed: calculateTransferSpeed(metadata.size, elapsedMilliseconds),
      blob,
    }
    setFileTransfer(completedTransfer)
    addActivity(`File received and verified: ${metadata.name}.`)

    if (sessionId) {
      try {
        await recordTransfer(sessionId, {
          fileName: metadata.name,
          fileSize: metadata.size,
          mimeType: metadata.mimeType || null,
          transferDurationSeconds: Math.floor(elapsedMilliseconds / 1000),
          averageSpeed: calculateTransferSpeed(metadata.size, elapsedMilliseconds),
        })
        addActivity('Transfer details saved to history.')
      } catch (error) {
        updateFileTransfer({ historyError: error.message })
        addActivity(`File received, but transfer history could not be saved: ${error.message}`, 'error')
      }
    }

    receivedChunksRef.current = []
    receivedMetadataRef.current = null
    receivedBytesRef.current = 0
    transferStartRef.current = 0
  }, [addActivity, sessionId, setFileTransfer, updateFileTransfer])

  const handleDataChannelMessage = useCallback((event) => {
    if (role !== 'RECEIVER') {
      return
    }

    const data = event.detail
    if (typeof data === 'string') {
      let message
      try {
        message = JSON.parse(data)
      } catch {
        addActivity('Received an invalid file-transfer control message.', 'error')
        return
      }

      if (message.type === FILE_MESSAGE_TYPES.METADATA) {
        if (typeof message.name !== 'string'
            || !message.name
            || message.name.length > 255
            || !Number.isSafeInteger(message.size)
            || message.size < 0
            || !Number.isSafeInteger(message.totalChunks)
            || message.totalChunks !== Math.ceil(message.size / FILE_CHUNK_SIZE)
            || (message.mimeType != null
              && (typeof message.mimeType !== 'string' || message.mimeType.length > 100))) {
          const error = 'Received invalid file metadata.'
          setFileTransfer({ status: 'error', direction: 'receive', error })
          addActivity(error, 'error')
          receivedChunksRef.current = []
          receivedBytesRef.current = 0
          receivedMetadataRef.current = null
          transferStartRef.current = 0
          return
        }

        receivedChunksRef.current = []
        receivedBytesRef.current = 0
        receivedMetadataRef.current = message
        transferStartRef.current = Date.now()
        lastProgressUpdateRef.current = 0
        setFileTransfer({
          status: 'receiving',
          direction: 'receive',
          fileName: message.name,
          fileSize: message.size,
          bytesTransferred: 0,
          progress: message.size === 0 ? 100 : 0,
          speed: 0,
        })
        addActivity(`Receiving ${message.name} (${formatBytes(message.size)}).`)
        return
      }

      if (message.type === FILE_MESSAGE_TYPES.COMPLETE) {
        void finishReceiving().catch((error) => {
          setFileTransfer({
            status: 'error',
            direction: 'receive',
            error: `Could not finalize the received file: ${error.message}`,
          })
          addActivity(`Could not finalize the received file: ${error.message}`, 'error')
        })
      }
      return
    }

    const metadata = receivedMetadataRef.current
    if (!metadata || !(data instanceof ArrayBuffer)) {
      const error = 'Received file data without valid transfer metadata.'
      setFileTransfer({ status: 'error', direction: 'receive', error })
      addActivity(error, 'error')
      return
    }

    if (receivedChunksRef.current.length >= metadata.totalChunks
        || receivedBytesRef.current + data.byteLength > metadata.size) {
      const error = 'Received more file data than the metadata allows.'
      setFileTransfer({
        status: 'error',
        direction: 'receive',
        fileName: metadata.name,
        fileSize: metadata.size,
        error,
      })
      addActivity(error, 'error')
      receivedChunksRef.current = []
      receivedBytesRef.current = 0
      receivedMetadataRef.current = null
      return
    }

    receivedChunksRef.current.push(data)
    receivedBytesRef.current += data.byteLength
    const now = Date.now()
    if (now - lastProgressUpdateRef.current >= 100
        || receivedBytesRef.current === metadata.size) {
      updateFileTransfer({
        bytesTransferred: receivedBytesRef.current,
        progress: metadata.size === 0
          ? 100
          : Math.round(receivedBytesRef.current / metadata.size * 100),
        speed: calculateTransferSpeed(
          receivedBytesRef.current,
          now - transferStartRef.current,
        ),
      })
      lastProgressUpdateRef.current = now
    }
  }, [addActivity, finishReceiving, role, setFileTransfer, updateFileTransfer])

  useEffect(() => {
    window.addEventListener('data-channel-message', handleDataChannelMessage)
    return () => {
      window.removeEventListener('data-channel-message', handleDataChannelMessage)
    }
  }, [handleDataChannelMessage])

  useEffect(() => {
    if (!dataChannel) {
      return undefined
    }

    const handleClose = () => {
      const currentTransfer = useSessionStore.getState().fileTransfer
      if (currentTransfer.status === 'sending' || currentTransfer.status === 'receiving') {
        const error = 'Connection closed before the file transfer completed.'
        setFileTransfer({
          ...currentTransfer,
          status: 'error',
          error,
        })
        addActivity(error, 'error')
      }
    }

    dataChannel.addEventListener('close', handleClose)
    return () => dataChannel.removeEventListener('close', handleClose)
  }, [addActivity, dataChannel, setFileTransfer])

  const downloadFile = useCallback(() => {
    const blob = fileTransfer.blob
    if (!(blob instanceof Blob)) {
      setFileTransfer({
        status: 'error',
        direction: 'receive',
        error: 'There is no completed file available to download.',
      })
      return
    }

    const downloadUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = fileTransfer.fileName || 'quickdrop-download'
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
    addActivity(`Download started: ${fileTransfer.fileName}.`)
  }, [addActivity, fileTransfer.blob, fileTransfer.fileName, setFileTransfer])

  return { sendFile, downloadFile, fileTransfer }
}

export default useFileTransfer
