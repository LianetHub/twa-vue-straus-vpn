<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowLeft } from 'lucide-vue-next'
import AppCard from '@/components/common/AppCard.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppModal from '@/components/common/AppModal.vue'
import { useAccountStore } from '@/stores/account'
import { useMocks } from '@/services/account.service'
import { openBot } from '@/services/bot'
import { useToast } from '@/composables/useToast'

const account = useAccountStore()
const amount = ref('100')
const attempted = ref(false)
const confirmOpen = ref(false)
const toast = useToast()
const validAmount = computed(() => /^\d+$/.test(amount.value.trim())
  && Number.isSafeInteger(Number(amount.value)) && Number(amount.value) > 0)
const formattedAmount = computed(() => Number(amount.value).toLocaleString('ru-RU'))
function previewTopup() {
  attempted.value = true
  if (useMocks && validAmount.value) confirmOpen.value = true
}
function confirmTopup() {
  confirmOpen.value = false
  toast.show('Пополнение баланса пока недоступно')
}
</script>

<template>
  <div class="screen">
    <RouterLink class="back" :to="{ name: 'home' }"><ArrowLeft aria-hidden="true" />На главную</RouterLink>
    <h1 class="title">Пополнение баланса</h1>
    <AppCard class="wallet">
      <p class="wallet-label">Баланс STRAUS VPN</p>
      <p class="wallet-value">{{ account.balanceStars === null ? '—' : account.balanceStars.toLocaleString('ru-RU') }} <span aria-label="Stars">⭐</span></p>
    </AppCard>
    <form v-if="useMocks" class="form" @submit.prevent="previewTopup">
      <p class="intro">Выберите, сколько звёзд добавить на баланс</p>
      <div class="amounts" role="group" aria-label="Сумма пополнения">
        <button v-for="value in [100, 250, 500, 1000]" :key="value" type="button" :aria-pressed="amount === String(value)" @click="amount = String(value)">{{ value }} ⭐</button>
      </div>
      <label class="amount-label" for="topup-amount">Своя сумма</label>
      <div class="amount-field">
        <input id="topup-amount" v-model="amount" name="amount" type="text" inputmode="numeric" autocomplete="off" :aria-invalid="attempted && !validAmount || undefined" :aria-describedby="attempted && !validAmount ? 'amount-error' : undefined" />
        <span aria-hidden="true">⭐</span>
      </div>
      <p v-if="attempted && !validAmount" id="amount-error" class="error" role="alert">Укажите целое число звёзд больше нуля</p>
      <AppButton type="submit" block>Продолжить</AppButton>
    </form>
    <template v-else>
      <p class="intro">Баланс и пополнение в приложении пока недоступны. Подписку можно оплатить в боте.</p>
      <AppButton block @click="openBot()">Открыть бот</AppButton>
    </template>
    <AppModal v-if="useMocks" :open="confirmOpen" title="Пополнение баланса" @close="confirmOpen = false">
      <p class="intro">Сумма пополнения</p>
      <p class="confirmation-amount">{{ formattedAmount }} ⭐</p>
      <template #footer><AppButton block @click="confirmTopup">Пополнить через Telegram Stars</AppButton></template>
    </AppModal>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
.screen, .form { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
.back { display: inline-flex; align-items: center; align-self: flex-start; gap: 0.375rem; color: #456177; font-size: 0.875rem; text-decoration: none; min-height: 2.75rem; }
.back svg { width: 1rem; height: 1rem; }
.title { font-size: 1.5rem; line-height: 1.2; font-weight: 700; }
.wallet { background: $color-card; }
.wallet-label { color: #456177; font-size: 0.875rem; }
.wallet-value, .confirmation-amount { margin-top: 0.5rem; font-size: 2rem; line-height: 1.2; font-weight: 700; overflow-wrap: anywhere; }
.wallet-value span { font-size: 1.5rem; }
.intro { font-size: 0.875rem; line-height: 1.5; }
.amounts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.375rem; }
.amounts button { padding: 0.5rem 0.25rem; min-height: 2.75rem; border: 0.0625rem solid $color-outline; border-radius: 0.75rem; background: $color-surface; color: $color-ink; font-size: 0.8125rem; font-weight: 700; white-space: nowrap; cursor: pointer; }
.amounts button[aria-pressed='true'] { background: $color-accent; border-color: #e4c02e; }
.amount-label { font-size: 0.875rem; font-weight: 500; margin-bottom: -0.5rem; }
.amount-field { display: flex; align-items: center; gap: 0.5rem; padding: 0.75rem 1rem; border: 0.0625rem solid $color-outline; border-radius: 0.875rem; background: $color-surface; }
.amount-field:focus-within { outline: $border-width solid $color-ink; }
.amount-field input { width: 100%; min-width: 0; padding: 0; border: 0; background: transparent; outline: none; font-size: 1.25rem; font-weight: 700; color: $color-ink; }
.error { color: #a62332; font-size: 0.875rem; }
.amounts button:focus-visible, .back:focus-visible { outline: $border-width solid $color-ink; outline-offset: 0.125rem; }
</style>
