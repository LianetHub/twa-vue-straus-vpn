import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { getAccount } from '@/services/account.service'
import { captureError } from '@/services/session'
import type { AccountSnapshot } from '@/types/account'
import type { AppError } from '@/types/error'
import { singleFlight } from '@/utils/single-flight'

export const useAccountStore = defineStore('account', () => {
  const snapshot = ref<AccountSnapshot | null>(null)
  const balanceStars = computed(() => {
    const value = snapshot.value?.balanceStars
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
  })
  const loading = ref(false)
  const error = ref<AppError | null>(null)
  const flight = { current: null as Promise<void> | null }
  const returnFlight = { current: null as Promise<void> | null }

  function fetch(force = false): Promise<void> {
    if (!force && snapshot.value && !error.value) return Promise.resolve()
    return singleFlight(flight, async () => {
      loading.value = true
      error.value = null
      try {
        snapshot.value = await getAccount()
      } catch (cause) {
        error.value = captureError(cause)
        // Do not leave a personal key visible after authentication is rejected.
        if (error.value.kind === 'unauthorized') snapshot.value = null
      } finally {
        loading.value = false
      }
    })
  }

  function refreshAfterReturn(): Promise<void> {
    return singleFlight(returnFlight, async () => {
      // A request started before leaving may contain the old key. Never reuse it
      // as the post-return refresh, even if it has not completed yet.
      if (flight.current) await flight.current
      await fetch(true)
    })
  }

  return { snapshot, balanceStars, loading, error, fetch, refreshAfterReturn }
})
