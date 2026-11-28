import { defineStore } from 'pinia'
import { ref } from 'vue'
import { paymentService } from '@/services/payment.service'
import { captureError } from '@/services/session'
import { AppError } from '@/types/error'
import type {
  CreatePaymentInput,
  CreateTopupInput,
  Payment,
  PaymentHistoryItem,
  Tariff,
} from '@/types/payment'
import { singleFlight } from '@/utils/single-flight'

export const usePaymentStore = defineStore('payment', () => {
  const tariffs = ref<Tariff[]>([])
  const currentPayment = ref<Payment | null>(null)
  const history = ref<PaymentHistoryItem[]>([])
  const tariffsLoaded = ref(false)
  const historyLoaded = ref(false)
  const tariffsLoading = ref(false)
  const createLoading = ref(false)
  const statusLoading = ref(false)
  const topupLoading = ref(false)
  const historyLoading = ref(false)
  const tariffsError = ref<AppError | null>(null)
  const createError = ref<AppError | null>(null)
  const statusError = ref<AppError | null>(null)
  const topupError = ref<AppError | null>(null)
  const historyError = ref<AppError | null>(null)
  const tariffsFlight = { current: null as Promise<void> | null }
  const createFlight = { current: null as Promise<void> | null }
  const statusFlight = { current: null as Promise<void> | null }
  const topupFlight = { current: null as Promise<void> | null }
  const historyFlight = { current: null as Promise<void> | null }

  function fetchTariffs(): Promise<void> {
    return singleFlight(tariffsFlight, async () => {
      tariffsLoading.value = true
      tariffsError.value = null
      try {
        tariffs.value = await paymentService.getTariffs()
        tariffsLoaded.value = true
      } catch (cause) {
        tariffsError.value = captureError(cause)
      } finally {
        tariffsLoading.value = false
      }
    })
  }

  function create(input: CreatePaymentInput): Promise<void> {
    return singleFlight(createFlight, async () => {
      createLoading.value = true
      try {
        currentPayment.value = await paymentService.createPayment(input)
        createError.value = null
      } catch (cause) {
        createError.value = captureError(cause)
      } finally {
        createLoading.value = false
      }
    })
  }

  function refreshStatus(): Promise<void> {
    const id = currentPayment.value?.id
    if (!id) {
      statusError.value = new AppError('client')
      return Promise.resolve()
    }
    return singleFlight(statusFlight, async () => {
      statusLoading.value = true
      statusError.value = null
      try {
        currentPayment.value = await paymentService.getPayment(id)
      } catch (cause) {
        statusError.value = captureError(cause)
      } finally {
        statusLoading.value = false
      }
    })
  }

  function createTopup(input: CreateTopupInput): Promise<void> {
    return singleFlight(topupFlight, async () => {
      topupLoading.value = true
      try {
        currentPayment.value = await paymentService.createTopup(input)
        topupError.value = null
      } catch (cause) {
        topupError.value = captureError(cause)
      } finally {
        topupLoading.value = false
      }
    })
  }

  function fetchHistory(): Promise<void> {
    return singleFlight(historyFlight, async () => {
      historyLoading.value = true
      historyError.value = null
      try {
        history.value = await paymentService.getHistory()
        historyLoaded.value = true
      } catch (cause) {
        historyError.value = captureError(cause)
      } finally {
        historyLoading.value = false
      }
    })
  }

  return {
    tariffs,
    currentPayment,
    history,
    tariffsLoaded,
    historyLoaded,
    tariffsLoading,
    createLoading,
    statusLoading,
    topupLoading,
    historyLoading,
    tariffsError,
    createError,
    statusError,
    topupError,
    historyError,
    fetchTariffs,
    create,
    refreshStatus,
    createTopup,
    fetchHistory,
  }
})
