const normalizeHost = value => (value || '').toString().trim().toLowerCase()

const getRuntimeHost = () => {
  if (typeof window === 'undefined') return ''
  return normalizeHost(window.location.hostname)
}

export const getSharedCookieDomain = () => {
  const runtimeHost = getRuntimeHost()
  const publicHost = normalizeHost(process.env.REACT_APP_PUBLIC_HOST)

  if (!runtimeHost || !publicHost) return undefined

  if (runtimeHost === publicHost || runtimeHost.endsWith(`.${publicHost}`)) {
    return `.${publicHost}`
  }

  return undefined
}

const buildCookieAttributes = ({ expires, domain } = {}) => {
  const attributes = ['path=/']

  if (expires instanceof Date && !Number.isNaN(expires.getTime())) {
    attributes.push(`expires=${expires.toUTCString()}`)
  }

  if (domain) {
    attributes.push(`domain=${domain}`)
  }

  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    attributes.push('Secure')
  }

  attributes.push('SameSite=Lax')

  return attributes.join('; ')
}

const getCookieDomainCandidates = () => {
  const runtimeHost = getRuntimeHost()
  const documentDomain = typeof document === 'undefined'
    ? ''
    : normalizeHost(document.domain)
  const sharedDomain = normalizeHost(getSharedCookieDomain())

  return [...new Set([
    runtimeHost,
    runtimeHost && `.${runtimeHost}`,
    documentDomain,
    documentDomain && `.${documentDomain}`,
    sharedDomain,
    sharedDomain && sharedDomain.startsWith('.') ? sharedDomain.slice(1) : sharedDomain
  ].filter(Boolean))]
}

export const getCookie = token => {
  if (typeof document === 'undefined') return undefined

  const cookies = document.cookie.replace(/\s/g, '').split(';').filter(Boolean)
  const cookiesPairs = cookies.map(cookie => cookie.split('='))
  for (const cookie of cookiesPairs) {
    const [key, ...valueParts] = cookie
    if (key === token) return decodeURIComponent(valueParts.join('='))
  }
}

export const setAuthCookie = ({ name, value, expires }) => {
  const serializedValue = encodeURIComponent(value ?? '')
  const attributes = buildCookieAttributes({
    expires,
    domain: getSharedCookieDomain()
  })

  document.cookie = `${name}=${serializedValue}; ${attributes}`
}

export const clearCookie = name => {
  const expiredAt = new Date(0)

  document.cookie = `${name}=; ${buildCookieAttributes({ expires: expiredAt })}`

  getCookieDomainCandidates().forEach(domain => {
    document.cookie = `${name}=; ${buildCookieAttributes({ expires: expiredAt, domain })}`
  })
}

export const clearAllCookies = () => {
  if (typeof document === 'undefined') return

  document.cookie
    .split(';')
    .map(cookie => cookie.split('=')[0]?.trim())
    .filter(Boolean)
    .forEach(clearCookie)
}
