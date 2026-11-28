import { defineStore } from 'pinia'
import { ref } from 'vue'
import { captureError } from '@/services/session'
import { userService } from '@/services/user.service'
import type { AppError } from '@/types/error'
import type { UserProfile } from '@/types/user'
import { singleFlight } from '@/utils/single-flight'

export const useUserStore = defineStore('user', () => {
  const profile = ref<UserProfile | null>(null)
  const loading = ref(false)
  const error = ref<AppError | null>(null)
  const flight = { current: null as Promise<void> | null }

  function load(): Promise<void> {
    return singleFlight(flight, async () => {
      loading.value = true
      error.value = null
      try {
        profile.value = await userService.getProfile()
      } catch (cause) {
        error.value = captureError(cause)
      } finally {
        loading.value = false
      }
    })
  }

  return { profile, loading, error, fetch: load }
})
