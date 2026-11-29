import { defineStore } from 'pinia'
import { ref } from 'vue'
import { getTariffs } from '@/services/account.service'
import { captureError } from '@/services/session'
import { singleFlight } from '@/utils/single-flight'
import type { BotTariff } from '@/types/account'
import type { AppError } from '@/types/error'

export const useTariffsStore = defineStore('tariffs', () => {
  const items = ref<BotTariff[] | null>(null)
  const loading = ref(false)
  const error = ref<AppError | null>(null)
  const initialized = ref(false)
  const flight = { current: null as Promise<void> | null }

  function fetch(force = false): Promise<void> {
    if (!force && initialized.value) return Promise.resolve()
    return singleFlight(flight, async () => {
      loading.value = true
      error.value = null
      try { items.value = await getTariffs() }
      catch (cause) { error.value = captureError(cause) }
      finally {
        initialized.value = true
        loading.value = false
      }
    })
  }

  return { items, loading, error, fetch }
})
