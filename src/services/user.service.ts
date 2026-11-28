import { request } from '@/services/api'
import type { UserProfile } from '@/types/user'

export interface UserService {
  getProfile(): Promise<UserProfile>
}

export const userService: UserService = {
  async getProfile() {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { getMockProfile } = await import('@/mocks/user')
      return getMockProfile()
    }
    return request<UserProfile>('/api/user')
  },
}
