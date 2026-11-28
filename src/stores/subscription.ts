import { defineStore } from 'pinia'
import { ref } from 'vue'
import { captureError } from '@/services/session'
import { subscriptionService } from '@/services/subscription.service'
import type { AppError } from '@/types/error'
import type { GiftInput, GiftResult, RenewInput, Subscription } from '@/types/subscription'
import { singleFlight } from '@/utils/single-flight'

export const useSubscriptionStore = defineStore('subscription', () => {
  const subscription = ref<Subscription | null>(null)
  const lastGift = ref<GiftResult | null>(null)
  const loading = ref(false)
  const renewLoading = ref(false)
  const giftLoading = ref(false)
  const error = ref<AppError | null>(null)
  const renewError = ref<AppError | null>(null)
  const giftError = ref<AppError | null>(null)
  const fetchFlight = { current: null as Promise<void> | null }
  const renewFlight = { current: null as Promise<void> | null }
  const giftFlight = { current: null as Promise<void> | null }

  function fetch(): Promise<void> {
    return singleFlight(fetchFlight, async () => {
      loading.value = true
      error.value = null
      try {
        subscription.value = await subscriptionService.getCurrent()
      } catch (cause) {
        error.value = captureError(cause)
      } finally {
        loading.value = false
      }
    })
  }

  function renew(input: RenewInput): Promise<void> {
    return singleFlight(renewFlight, async () => {
      renewLoading.value = true
      renewError.value = null
      try {
        subscription.value = await subscriptionService.renew(input)
      } catch (cause) {
        renewError.value = captureError(cause)
      } finally {
        renewLoading.value = false
      }
    })
  }

  function gift(input: GiftInput): Promise<void> {
    return singleFlight(giftFlight, async () => {
      giftLoading.value = true
      try {
        lastGift.value = await subscriptionService.gift(input)
        giftError.value = null
      } catch (cause) {
        giftError.value = captureError(cause)
      } finally {
        giftLoading.value = false
      }
    })
  }

  return {
    subscription,
    lastGift,
    loading,
    renewLoading,
    giftLoading,
    error,
    renewError,
    giftError,
    fetch,
    renew,
    gift,
  }
})
