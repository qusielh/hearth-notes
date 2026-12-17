export type UrlResult = { ok: true; url: string } | { ok: false; error: string }

const BLOCKED_SCHEME = /^(javascript|data|file|vbscript|blob|about|chrome|chrome-extension|ms-msdt|shell):/i
const LOOKS_LIKE_HOST = /^(www\.)?[^\s/?#]+\.[^\s/?#]{2,}(?:[/?#].*)?$/i
const LOCAL_HOST = /^localhost(?::\d+)?(?:[/?#].*)?$/i

function validateMailto(value: string): UrlResult {
  const address = value.slice('mailto:'.length).trim()
  if (!address || /\s/.test(address) || !/^[^@]+@[^@]+\.[^@]+$/.test(address)) {
    return { ok: false, error: 'Enter an email address after mailto:, like mailto:hello@example.com.' }
  }
  return { ok: true, url: `mailto:${address}` }
}

/**
 * Normalises a user-entered link and accepts only http, https, and mailto.
 * Bare hostnames receive https://; dangerous schemes are rejected before any
 * value can reach shell.openExternal.
 */
export function normalizeLinkUrl(raw: string): UrlResult {
  const value = raw.trim()
  if (!value) {
    return { ok: false, error: 'Enter a link first.' }
  }
  if (BLOCKED_SCHEME.test(value)) {
    return { ok: false, error: 'That link type is not allowed. Use an http, https, or mailto link.' }
  }
  if (/^mailto:/i.test(value)) {
    return validateMailto(value)
  }

  let candidate: string
  if (/^https?:\/\//i.test(value)) {
    candidate = value
  } else if (value.startsWith('//')) {
    candidate = `https:${value}`
  } else if (LOOKS_LIKE_HOST.test(value) || LOCAL_HOST.test(value)) {
    // Checked before the generic scheme pattern because localhost:5173 looks like a scheme.
    candidate = `https://${value}`
  } else {
    return { ok: false, error: 'Use a full web address, like https://example.com.' }
  }

  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return { ok: false, error: 'That web address does not look valid.' }
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only http, https, and mailto links are allowed.' }
  }
  if (!parsed.hostname) {
    return { ok: false, error: 'That web address is missing a host name.' }
  }
  return { ok: true, url: parsed.toString() }
}

/** Re-validates a URL immediately before handing it to the operating system. */
export function isAllowedExternalUrl(raw: string): boolean {
  const result = normalizeLinkUrl(raw)
  return result.ok && result.url === raw
}
