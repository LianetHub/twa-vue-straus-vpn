import { defineStore } from 'pinia'
import { ref } from 'vue'
import { referralService } from '@/services/referral.service'
import { captureError } from '@/services/session'
import type { AppError } from '@/types/error'
import type { ReferralStats } from '@/types/referral'
import { singleFlight } from '@/utils/single-flight'

export const useReferralStore = defineStore('referral', () => {
  const stats = ref<ReferralStats | null>(null)
  const loading = ref(false)
  const withdrawLoading = ref(false)
  const error = ref<AppError | null>(null)
  const withdrawError = ref<AppError | null>(null)
  const fetchFlight = { current: null as Promise<void> | null }
  const withdrawFlight = { current: null as Promise<void> | null }

  function load(): Promise<void> {
    return singleFlight(fetchFlight, async () => {
      loading.value = true
      error.value = null
      try {
        stats.value = await referralService.getStats()
      } catch (cause) {
        error.value = captureError(cause)
      } finally {
        loading.value = false
      }
    })
  }

  function withdraw(): Promise<void> {
    return singleFlight(withdrawFlight, async () => {
      withdrawLoading.value = true
      try {
        stats.value = await referralService.withdraw()
        withdrawError.value = null
      } catch (cause) {
        withdrawError.value = captureError(cause)
      } finally {
        withdrawLoading.value = false
      }
    })
  }

  return { stats, loading, withdrawLoading, error, withdrawError, fetch: load, withdraw }
})
