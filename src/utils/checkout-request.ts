import type { OrderInput } from '@/types/commerce'

const key = 'straus.checkout.pending'
/** Keep the operation ID across reloads after a response was lost. No account data. */
export function checkoutRequest(input: OrderInput): string {
  const signature = JSON.stringify(input)
  try {
    const previous = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (previous?.signature === signature && typeof previous.requestId === 'string') return previous.requestId
  } catch { /* Storage may be unavailable in an embedded browser. */ }
  const requestId = crypto.randomUUID()
  try { sessionStorage.setItem(key, JSON.stringify({ signature, requestId })) } catch { /* In-memory retry still works. */ }
  return requestId
}
export function finishCheckoutRequest() {
  try { sessionStorage.removeItem(key) } catch { /* Optional persistence. */ }
}
