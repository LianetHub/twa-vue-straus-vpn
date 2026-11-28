/** initData may only be sent to the application's own API. */
export function apiUrl(base: string, path: string, origin: string): string {
  const url = new URL(`${base}${path}`, origin)
  if (url.origin !== origin || !url.pathname.startsWith('/api/') || url.username || url.password) {
    throw new Error('Invalid API origin or path')
  }
  return url.href
}
