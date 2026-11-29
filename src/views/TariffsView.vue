<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Coins, Star } from 'lucide-vue-next'
import AppButton from '@/components/common/AppButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import OrderCheckout from '@/components/payments/OrderCheckout.vue'
import ScreenState from '@/components/common/ScreenState.vue'
import { getTariffs } from '@/services/account.service'
import { useAccountStore } from '@/stores/account'
import { useRoute } from 'vue-router'
import type { OrderInput, PaymentMethod } from '@/types/commerce'
import { captureError } from '@/services/session'
import type { BotTariff } from '@/types/account'
import type { AppError } from '@/types/error'

const tariffs = ref<BotTariff[] | null>(null)
const loading = ref(false)
const error = ref<AppError | null>(null)
const currency = ref<'stars' | 'usdt'>('stars')
const selected = ref<BotTariff | null>(null)
const input = ref<OrderInput | null>(null)
const account = useAccountStore()
const route = useRoute()
const enabled = computed(() => account.snapshot?.capabilities?.commerce === true)
const currencyEnabled = computed(() => enabled.value && (currency.value === 'stars' || account.snapshot?.capabilities?.usdt === true))
async function load() {
  if (loading.value) return
  loading.value = true
  error.value = null
  try { tariffs.value = await getTariffs() }
  catch (cause) { error.value = captureError(cause) }
  finally { loading.value = false }
}
function purchase(tariff: BotTariff, method: PaymentMethod = currency.value) {
  selected.value = tariff
  input.value = {kind: route.query.gift === '1' ? 'gift' : 'subscription', tariffId: tariff.id, method}
}
onMounted(load)
</script>

<template>
  <div class="screen">
    <ScreenState fill :loading="tariffs === null && !error" :error="error?.kind" :retrying="loading" @retry="load">
    <h1 class="title">{{ route.query.gift === '1' ? 'Выберите подарок' : 'Тарифы' }}</h1>
    <p class="intro">Выберите удобный способ оплаты и срок подписки</p>
    <div class="currency-switch" :class="{ 'is-usdt': currency === 'usdt' }" role="group" aria-label="Способ оплаты">
      <span class="currency-indicator" aria-hidden="true" />
      <button type="button" :aria-pressed="currency === 'stars'" @click="currency = 'stars'"><Star aria-hidden="true" />Telegram Stars</button>
      <button type="button" :aria-pressed="currency === 'usdt'" @click="currency = 'usdt'"><Coins aria-hidden="true" />USDT</button>
    </div>
    <p class="payment-note">{{ currency === 'stars' ? 'Оплата звёздами Telegram через бот' : 'Оплата USDT через CryptoBot — счёт создаётся в боте' }}</p>
    <p v-if="!currencyEnabled" role="status">Оплата временно недоступна</p>
      <AppCard v-for="tariff in tariffs" :key="tariff.id" class="tariff">
        <div class="tariff-heading">
          <h2>{{ tariff.title }}</h2>
          <span v-if="currency === 'stars'" class="price">{{ tariff.priceStars }} <span aria-label="Telegram Stars">⭐</span></span>
          <span v-else class="price">{{ tariff.priceUsdt }} <span class="unit">USDT</span></span>
        </div>
        <AppButton block :disabled="!currencyEnabled" @click="purchase(tariff)">{{ currency === 'stars' ? 'Оплатить Telegram Stars' : 'Оплатить через CryptoBot' }}</AppButton>
        <AppButton v-if="enabled && account.balanceStars !== null" block variant="secondary" @click="purchase(tariff, 'balance')">Оплатить с баланса · {{ tariff.priceStars }} ⭐</AppButton>
      </AppCard>
      <p class="note">До 2 устройств на один ключ. Оплачивайте только счёт с выбранным тарифом и суммой.</p>
    </ScreenState>
    <OrderCheckout :input="input" :title="`${route.query.gift === '1' ? 'Подарок' : 'Подписка'} на ${selected?.title ?? ''}`" :price="input?.method === 'usdt' ? `${selected?.priceUsdt} USDT` : `${selected?.priceStars} ⭐`" @close="input = null" />
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
.screen { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
.title { font-size: 1.5rem; font-weight: 700; }
.intro, .note, .payment-note { font-size: 0.875rem; line-height: 1.4; }
.payment-note { color: #456177; min-height: 2.5rem; }
.currency-switch { position: relative; display: flex; padding: 0.25rem; border: 0.0625rem solid $color-outline; border-radius: 1rem; background: #e1f1fb; }
.currency-indicator { position: absolute; top: 0.25rem; bottom: 0.25rem; left: 0.25rem; width: calc((100% - 0.5rem) / 2); border: 0.0625rem solid #e4c02e; border-radius: 0.75rem; background: $color-accent; box-shadow: 0 0.125rem 0.375rem #061e3a0d; transform: translateX(0); transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1); pointer-events: none; }
.is-usdt .currency-indicator { transform: translateX(100%); }
.currency-switch button { position: relative; z-index: 1; display: inline-flex; flex: 1; align-items: center; justify-content: center; gap: 0.35rem; min-width: 0; min-height: 2.75rem; border: 0.0625rem solid transparent; border-radius: 0.75rem; background: transparent; color: #456177; font-size: 0.8125rem; font-weight: 700; cursor: pointer; transition: color 0.2s; }
.currency-switch button[aria-pressed='true'] { color: $color-ink; }
.currency-switch button:focus-visible { outline: $border-width solid $color-ink; }
.currency-switch svg { width: 1rem; height: 1rem; }
.tariff { display: flex; flex-direction: column; gap: 1rem; }
.tariff-heading { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; font-weight: 700; }
.tariff-heading h2 { font-size: 1.125rem; }
.price { font-size: 1.25rem; white-space: nowrap; }
.unit { font-size: 0.875rem; }
.checkout-price { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.5rem; font-size: 2rem; font-weight: 700; margin-block: 0.5rem; }
.checkout-unit { font-size: 1rem; }
.checkout-note { margin-top: 1rem; padding: 0.875rem; border-radius: 0.875rem; background: $color-card; font-size: 0.875rem; }
@media (prefers-reduced-motion: reduce) { .currency-indicator, .currency-switch button { transition: none; } }
</style>
