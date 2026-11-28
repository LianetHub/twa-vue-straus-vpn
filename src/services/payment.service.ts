import { request } from '@/services/api'
import type {
  CreatePaymentInput,
  CreateTopupInput,
  Payment,
  PaymentHistoryItem,
  Tariff,
} from '@/types/payment'

export interface PaymentService {
  getTariffs(): Promise<Tariff[]>
  createPayment(input: CreatePaymentInput): Promise<Payment>
  getPayment(id: string): Promise<Payment>
  createTopup(input: CreateTopupInput): Promise<Payment>
  getHistory(): Promise<PaymentHistoryItem[]>
}

export const paymentService: PaymentService = {
  async getTariffs() {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { getMockTariffs } = await import('@/mocks/tariffs')
      return getMockTariffs()
    }
    return request<Tariff[]>('/api/tariffs')
  },

  async createPayment(input) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { createMockPayment } = await import('@/mocks/payments')
      return createMockPayment(input)
    }
    return request<Payment>('/api/payments', { body: input })
  },

  async getPayment(id) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { getMockPayment } = await import('@/mocks/payments')
      return getMockPayment(id)
    }
    return request<Payment>(`/api/payments/${encodeURIComponent(id)}`)
  },

  async createTopup(input) {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { createMockTopup } = await import('@/mocks/payments')
      return createMockTopup(input)
    }
    return request<Payment>('/api/payments/topup', { body: input })
  },

  async getHistory() {
    if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === 'true') {
      const { getMockHistory } = await import('@/mocks/payments')
      return getMockHistory()
    }
    return request<PaymentHistoryItem[]>('/api/payments/history')
  },
}
