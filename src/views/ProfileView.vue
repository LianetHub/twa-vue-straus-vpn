<script setup lang="ts">
import { nextTick, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import AccountState from '@/components/common/AccountState.vue'
import VpnKeyCard from '@/components/profile/VpnKeyCard.vue'
import ConnectionGuide from '@/components/profile/ConnectionGuide.vue'
import { useAccountStore } from '@/stores/account'

const route = useRoute()
const account = useAccountStore()
async function scrollToConnect() {
  if (route.hash !== '#connect') return
  await nextTick()
  document.getElementById('connect')?.scrollIntoView({ block: 'start' })
}
watch(() => [route.hash, account.snapshot], scrollToConnect)
onMounted(scrollToConnect)
</script>

<template>
  <div class="screen">
    <h1 class="title">Профиль<span v-if="account.snapshot?.user.firstName"> — {{ account.snapshot.user.firstName }}</span></h1>
    <AccountState v-slot="{ account: data }"><VpnKeyCard /><ConnectionGuide />
      <section v-if="data.orders?.length" class="history"><h2>История платежей</h2><RouterLink v-for="order in data.orders" :key="order.id" class="history-item" :to="{name:'order',params:{id:order.id}}"><span>{{ order.kind === 'topup' ? 'Пополнение' : order.kind === 'gift' ? 'Подарок' : 'Подписка' }}</span><strong>{{ order.amount }} {{ order.currency === 'XTR' ? '⭐' : 'USDT' }}</strong><small>{{ order.status === 'fulfilled' ? 'Выполнен' : order.status === 'awaiting_key' ? 'Готовим ключ' : order.status === 'expired' ? 'Срок счёта истёк' : 'Открыть заказ' }}</small></RouterLink></section>
    </AccountState>
  </div>
</template>

<style scoped lang="scss">
.screen { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
.title { font-size: 1.5rem; font-weight: 700; overflow-wrap: anywhere; }
.history { display: flex; flex-direction: column; gap: .75rem; } .history h2 { font-weight: 700; font-size: 1.2rem; } .history-item { display: grid; grid-template-columns: 1fr auto; gap: .5rem; padding: 1rem; border-radius: 1rem; background: #e8f7ff; } .history-item small { grid-column: 1/-1; }
</style>
