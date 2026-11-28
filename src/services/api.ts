/**
 * Клиент ходит только на свой backend (`/api/...`), не в Salebot.
 * Базовый URL пустой — тот же origin.
 * Непустой initData уходит только отсюда, заголовком `Authorization: tma …`.
 * Строку initData и этот заголовок в консоль не писать.
 */

import { getInitData } from '@/services/telegram'
import { AppError, toAppError, type ErrorKind } from '@/types/error'
import { apiUrl } from '@/utils/api-url'

const baseUrl = import.meta.env.VITE_API_BASE_URL ?? ''

/** Дольше этого запрос обрывается. Повтор пользователю, не вечный лоадер. */
export const REQUEST_TIMEOUT_MS = 15_000

type RequestOptions = {
  method?: string
  body?: unknown
  signal?: AbortSignal
}

function httpError(status: number): AppError {
  if (status === 401) return new AppError('unauthorized')
  if (status >= 500) return new AppError('server')
  return new AppError('client')
}

function canRetryGet(kind: ErrorKind): boolean {
  return kind === 'network' || kind === 'server'
}

async function requestOnce<T>(
  path: string,
  options: RequestOptions,
  method: string,
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new AppError('offline')
  }

  if (options.signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError')
  }

  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, REQUEST_TIMEOUT_MS)

  const onParentAbort = () => controller.abort()
  options.signal?.addEventListener('abort', onParentAbort)

  try {
    const headers = new Headers()
    const initData = getInitData()
    if (initData) headers.set('Authorization', `tma ${initData}`)
    if (options.body !== undefined) headers.set('Content-Type', 'application/json')

    const response = await fetch(apiUrl(baseUrl, path, window.location.origin), {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    })

    if (!response.ok) {
      void response.body?.cancel()
      throw httpError(response.status)
    }

    try {
      return (await response.json()) as T
    } catch (cause) {
      if (cause instanceof AppError) throw cause
      throw new AppError('server')
    }
  } catch (cause) {
    if (cause instanceof AppError) throw cause
    if (timedOut) throw new AppError('timeout')
    if (options.signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError')
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new AppError('offline')
    }
    if (cause instanceof TypeError) throw new AppError('network')
    throw new AppError('client')
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', onParentAbort)
  }
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method ?? (options.body !== undefined ? 'POST' : 'GET')).toUpperCase()
  const attempts = method === 'GET' ? 2 : 1
  let lastError: AppError | null = null

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await requestOnce<T>(path, options, method)
    } catch (cause) {
      const error = cause instanceof AppError ? cause : toAppError(cause)
      lastError = error
      const retry = attempt + 1 < attempts && canRetryGet(error.kind)
      if (!retry) throw error
    }
  }

  throw lastError ?? new AppError('network')
}
