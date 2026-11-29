<script setup lang="ts">
import { ref } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import OrderCheckout from '@/components/payments/OrderCheckout.vue'
import { useAccountStore } from '@/stores/account'
import type { OrderInput } from '@/types/commerce'
const account=useAccountStore(),amount=ref(100),input=ref<OrderInput|null>(null)
</script>
<template><div class="screen"><RouterLink :to="{name:'home'}">← На главную</RouterLink><h1>Пополнение баланса</h1>
<AppCard v-if="account.balanceStars!==null"><p>Баланс STRAUS VPN</p><p class="amount">{{account.balanceStars}} ⭐</p></AppCard>
<p>Выберите, сколько звёзд добавить на баланс STRAUS VPN</p>
<div class="amounts" role="group" aria-label="Сумма пополнения"><button v-for="value in [100,250,500,1000]" :key="value" type="button" :aria-pressed="amount===value" @click="amount=value">{{value}} ⭐</button></div>
<p v-if="!account.snapshot?.capabilities?.commerce" role="status">Пополнение временно недоступно</p>
<AppButton block :disabled="!account.snapshot?.capabilities?.commerce" @click="input={kind:'topup',method:'stars',amountStars:amount}">Пополнить через Telegram Stars</AppButton>
<OrderCheckout :input="input" title="Пополнение баланса" :price="`${amount} ⭐`" @close="input=null"/>
</div></template>
<style scoped lang="scss">@use '@/assets/styles/abstracts/variables' as *;.screen{display:flex;flex-direction:column;gap:1rem}h1{font-size:1.5rem;font-weight:700}.amount{font-size:2rem;font-weight:700;margin-top:.5rem}.amounts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:.375rem}.amounts button{min-height:3rem;border:1px solid $color-outline;border-radius:.75rem;background:white;font-weight:700;cursor:pointer}.amounts button[aria-pressed=true]{background:$color-accent}</style>
