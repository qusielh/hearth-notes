/**
 * Electron wraps renderer-bound IPC failures in "Error invoking remote method ...".
 * Toasts should show the real reason, not the transport prefix.
 */
export function errorMessage(error: unknown, fallback: string): string {
  let text = ''
  if (error instanceof Error) {
    text = error.message
  } else if (typeof error === 'string') {
    text = error
  }
  text = text
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^(?:Error:\s*)+/i, '')
    .trim()
  return text || fallback
}
