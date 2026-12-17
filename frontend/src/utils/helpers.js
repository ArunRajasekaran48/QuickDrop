export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '0 B'
  }
  if (bytes < 1024) {
    return `${bytes} B`
  }

  const units = ['KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unitIndex = -1

  do {
    value /= 1024
    unitIndex += 1
  } while (value >= 1024 && unitIndex < units.length - 1)

  return `${value.toFixed(value >= 10 ? 1 : 2)} ${units[unitIndex]}`
}

export function calculateTransferSpeed(bytes, elapsedMilliseconds) {
  if (!Number.isFinite(bytes) || elapsedMilliseconds <= 0) {
    return 0
  }
  return Math.round(bytes * 1000 / elapsedMilliseconds)
}
