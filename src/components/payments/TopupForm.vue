<script setup lang="ts">
import { computed, ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import AppField from '@/components/common/AppField.vue'
import PaymentMethodList from '@/components/payments/PaymentMethodList.vue'
import { MIN_TOPUP_RUB } from '@/mocks/payments'
import type { PaymentMethod } from '@/types/payment'
import { formatRub } from '@/utils/format'

const emit = defineEmits<{
  ready: [payload: { amountRub: number; method: Exclude<PaymentMethod, 'balance'> }]
}>()

const amount = ref('')
const method = ref<Exclude<PaymentMethod, 'balance'> | null>(null)
const attempted = ref(false)

const minNote = computed(() =>
  MIN_TOPUP_RUB === null ? '' : `Минимальная сумма — ${formatRub(MIN_TOPUP_RUB)}`,
)

function amountMessage(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed === '') return 'Укажите сумму'
  const normalized = trimmed.replace(/\s/g, '').replace(',', '.')
  if (!/^\d+(\.\d+)?$/.test(normalized)) return 'Укажите число'
  const value = Number(normalized)
  if (!Number.isFinite(value) || value <= 0) return 'Укажите положительное число'
  if (MIN_TOPUP_RUB !== null && value < MIN_TOPUP_RUB) return minNote.value
  return ''
}

function parsedAmount(raw: string): number | null {
  if (amountMessage(raw)) return null
  return Number(raw.trim().replace(/\s/g, '').replace(',', '.'))
}

const amountError = computed(() => (attempted.value ? amountMessage(amount.value) : ''))
const methodError = computed(() =>
  attempted.value && method.value === null ? 'Выберите способ оплаты' : '',
)

function selectMethod(next: PaymentMethod) {
  if (next === 'balance') return
  method.value = next
}

function onSubmit() {
  attempted.value = true
  const selected = method.value
  const value = parsedAmount(amount.value)
  if (!selected || value === null) return
  emit('ready', { amountRub: value, method: selected })
}
</script>

<template>
  <form class="screen" @submit.prevent="onSubmit">
    <h1 class="title">Пополнение</h1>
    <AppField
      v-model="amount"
      label="Сумма"
      name="amount"
      inputmode="decimal"
      autofocus
      :error="amountError"
    >
      <template #suffix>₽</template>
    </AppField>
    <p v-if="minNote && amountError !== minNote" class="note">{{ minNote }}</p>
    <section class="methods">
      <h2 class="section-title">Способ оплаты</h2>
      <PaymentMethodList
        :selected="method"
        :balance-disabled="false"
        :balance-low="false"
        hide-balance
        @select="selectMethod"
      />
      <p v-if="methodError" class="message">{{ methodError }}</p>
    </section>
    <AppButton type="submit" block>Пополнить</AppButton>
  </form>
</template>

<style scoped lang="scss">
.screen,
.methods {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.methods {
  gap: 0.5rem;
}

.title {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.2;
}

.section-title {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.2;
}

.note,
.message {
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.2;
}
</style>
