<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import AppField from '@/components/common/AppField.vue'
import AppModal from '@/components/common/AppModal.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ScreenState from '@/components/common/ScreenState.vue'
import PaymentMethodList from '@/components/payments/PaymentMethodList.vue'
import TariffCard from '@/components/payments/TariffCard.vue'
import { usePaymentStore } from '@/stores/payment'
import { useSubscriptionStore } from '@/stores/subscription'
import { useUserStore } from '@/stores/user'
import type { PaymentMethod } from '@/types/payment'
import { formatRub, formatUsdt, paymentMethodLabel } from '@/utils/format'

const paymentStore = usePaymentStore()
const userStore = useUserStore()
const subscriptionStore = useSubscriptionStore()

const phase = ref<'form' | 'success' | 'error'>('form')
const selectedId = ref<string | null>(null)
const username = ref('')
const method = ref<PaymentMethod | null>(null)
const attempted = ref(false)
const confirmOpen = ref(false)

const selectedTariff = computed(
  () => paymentStore.tariffs.find((tariff) => tariff.id === selectedId.value) ?? null,
)

const recipient = computed(() => username.value.trim().replace(/^@+/, ''))

const balanceLow = computed(() => {
  const balance = userStore.profile?.balanceRub
  if (balance === undefined || !selectedTariff.value) return false
  return balance < selectedTariff.value.discountPriceRub
})

const balanceDisabled = computed(() => userStore.profile === null || balanceLow.value)

const showLoader = computed(
  () =>
    paymentStore.tariffs.length === 0 &&
    !paymentStore.tariffsLoaded &&
    paymentStore.tariffsError === null,
)

const loadError = computed(() =>
  paymentStore.tariffsLoaded || paymentStore.tariffs.length > 0
    ? null
    : paymentStore.tariffsError?.kind ?? null,
)

const showEmpty = computed(
  () => paymentStore.tariffsLoaded && paymentStore.tariffs.length === 0,
)

const giftResult = computed(() =>
  phase.value === 'success' ? subscriptionStore.lastGift : null,
)

const confirmAmount = computed(() => {
  const tariff = selectedTariff.value
  if (!tariff || !method.value) return ''
  if (method.value === 'usdt') return formatUsdt(tariff.priceUsdt)
  return formatRub(tariff.discountPriceRub)
})

const actionLabel = computed(() => {
  if (!selectedTariff.value || !method.value) return 'Подарить'
  return `Подарить ${confirmAmount.value}`
})

function usernameMessage(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed === '') return 'Укажите username'
  if (/\s/.test(trimmed)) return 'Username без пробелов'
  if (trimmed.replace(/^@+/, '') === '') return 'Укажите username'
  return ''
}

const usernameError = computed(() => (attempted.value ? usernameMessage(username.value) : ''))
const methodError = computed(() =>
  attempted.value && method.value === null ? 'Выберите способ оплаты' : '',
)

watch(
  () => paymentStore.tariffs,
  (list) => {
    if (selectedId.value && list.some((tariff) => tariff.id === selectedId.value)) return
    selectedId.value = list.find((tariff) => tariff.id === 'm3')?.id ?? list[0]?.id ?? null
  },
  { immediate: true },
)

watch(balanceLow, (low) => {
  if (low && method.value === 'balance') method.value = null
})

function openConfirm() {
  if (subscriptionStore.giftLoading) return
  attempted.value = true
  if (usernameMessage(username.value) || !selectedTariff.value || !method.value) return
  if (method.value === 'balance' && balanceDisabled.value) return
  confirmOpen.value = true
}

function cancelConfirm() {
  if (subscriptionStore.giftLoading) return
  confirmOpen.value = false
}

async function sendGift() {
  const tariff = selectedTariff.value
  const selectedMethod = method.value
  const name = recipient.value
  if (!tariff || !selectedMethod || usernameMessage(username.value) || !name) return
  if (selectedMethod === 'balance' && balanceDisabled.value) return
  if (subscriptionStore.giftLoading) return
  await subscriptionStore.gift({
    tariffId: tariff.id,
    username: name,
    method: selectedMethod,
  })
  if (subscriptionStore.giftLoading) return
  confirmOpen.value = false
  if (subscriptionStore.giftError) {
    phase.value = 'error'
    return
  }
  if (subscriptionStore.lastGift) phase.value = 'success'
}

function reloadTariffs() {
  void paymentStore.fetchTariffs()
}

onMounted(() => {
  void paymentStore.fetchTariffs()
  void userStore.fetch()
})
</script>

<template>
  <AppCard v-if="giftResult" tone="accent" class="panel">
    <p class="title">Подписка оформлена в подарок</p>
    <p class="meta">{{ giftResult.tariffTitle }} · {{ formatRub(giftResult.amountRub) }}</p>
    <p class="meta">{{ giftResult.recipient }}</p>
  </AppCard>
  <ScreenState
    v-else-if="phase === 'error'"
    :error="subscriptionStore.giftError?.kind ?? 'client'"
    :retrying="subscriptionStore.giftLoading"
    @retry="sendGift"
  />
  <ScreenState
    v-else
    :loading="showLoader"
    :error="loadError"
    :empty="showEmpty"
    :retrying="paymentStore.tariffsLoading"
    @retry="reloadTariffs"
  >
  <form class="screen" @submit.prevent="openConfirm">
    <h1 class="title">Подарить подписку</h1>
    <div class="cards">
      <TariffCard
        v-for="tariff in paymentStore.tariffs"
        :key="tariff.id"
        :tariff="tariff"
        :selected="tariff.id === selectedId"
        :show-usdt="method === 'usdt' && tariff.id === selectedId"
        @select="selectedId = tariff.id"
      />
    </div>
    <AppField
      v-model="username"
      label="Username получателя"
      name="username"
      placeholder="username"
      autofocus
      :error="usernameError"
    />
    <section class="methods">
      <h2 class="section-title">Способ оплаты</h2>
      <PaymentMethodList
        :selected="method"
        :balance-disabled="balanceDisabled"
        :balance-low="balanceLow"
        @select="method = $event"
      />
      <p v-if="methodError" class="message">{{ methodError }}</p>
    </section>
    <AppButton type="submit" block :loading="subscriptionStore.giftLoading">
      {{ actionLabel }}
    </AppButton>
  </form>
    <template #empty>
      <EmptyState title="Тарифов пока нет" description="Список тарифов временно пуст." />
    </template>
  </ScreenState>
  <AppModal :open="confirmOpen" title="Подтвердите подарок" persistent @close="cancelConfirm">
    <div v-if="selectedTariff && method" class="summary">
      <p>{{ recipient }}</p>
      <p>{{ selectedTariff.title }} · {{ confirmAmount }}</p>
      <p>{{ paymentMethodLabel(method) }}</p>
    </div>
    <template #footer>
      <AppButton
        variant="secondary"
        :disabled="subscriptionStore.giftLoading"
        @click="cancelConfirm"
      >
        Отмена
      </AppButton>
      <AppButton :loading="subscriptionStore.giftLoading" @click="sendGift">Подтвердить</AppButton>
    </template>
  </AppModal>
</template>

<style scoped lang="scss">
.screen,
.cards,
.methods,
.summary,
.panel {
  display: flex;
  flex-direction: column;
}

.screen {
  gap: 1rem;
}

.cards,
.methods,
.summary {
  gap: 0.5rem;
}

.panel {
  gap: 0.75rem;
}

.title {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.2;
}

.section-title,
.meta,
.summary,
.message {
  font-weight: 700;
  line-height: 1.2;
}

.section-title {
  font-size: 1rem;
}

.message {
  font-size: 0.75rem;
}
</style>
