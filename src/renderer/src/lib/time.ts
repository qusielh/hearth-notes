/** Relative "edited" labels for cards and the workspace meta row. */
export function relativeTime(iso: string, now = Date.now()): string {
  const then = Date.parse(iso)
  if (Number.isNaN(then)) {
    return 'recently'
  }
  const seconds = Math.max(0, Math.round((now - then) / 1000))
  if (seconds < 45) {
    return 'just now'
  }
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) {
    return `${minutes} min ago`
  }
  const hours = Math.round(minutes / 60)
  if (hours < 22) {
    return `${hours} hr ago`
  }
  const days = Math.round(hours / 24)
  if (days === 1) {
    return 'yesterday'
  }
  if (days < 7) {
    return `${days} days ago`
  }
  const date = new Date(then)
  const sameYear = date.getFullYear() === new Date(now).getFullYear()
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' })
  })
}

/** "Edited just now" style labels with a stable capital letter. */
export function editedLabel(iso: string, now = Date.now()): string {
  const value = relativeTime(iso, now)
  return `Edited ${value}`
}
