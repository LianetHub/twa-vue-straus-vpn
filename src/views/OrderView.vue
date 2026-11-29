<script setup lang="ts">
import { computed,onMounted,onUnmounted,ref,watch } from 'vue'
import { useRoute } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import StateMascot from '@/components/common/StateMascot.vue'
import { getOrder,commerceMessage } from '@/services/commerce.service'
import { openPayment } from '@/services/bot'
import { captureError } from '@/services/session'
import { useAccountStore } from '@/stores/account'
import { copyText } from '@/utils/clipboard'
import { useToast } from '@/composables/useToast'
import type { Order } from '@/types/commerce'
const route=useRoute(),account=useAccountStore()
const order=ref<Order|null>(null),busy=ref(false),error=ref('')
const title=computed(()=>order.value?.status==='fulfilled'?'Готово!':order.value?.status==='awaiting_key'?'Оплата получена':order.value?.status==='expired'?'Срок счёта истёк':order.value?.status==='cancelled'?'Счёт отменён':'Ждём подтверждение')
async function refresh(){
 if(busy.value)return
 const id=String(route.params.id)
 busy.value=true;error.value=''
 try{const result=await getOrder(id);if(id!==String(route.params.id))return;if(result.error)error.value=commerceMessage(result.error);else if(result.order){order.value=result.order;if(['fulfilled','awaiting_key'].includes(result.order.status))await account.fetch(true)}}
 catch(cause){if(id===String(route.params.id)){error.value=captureError(cause).message;order.value=null}}
 finally{busy.value=false;if(id!==String(route.params.id))void refresh()}
}
watch(()=>route.params.id,()=>{order.value=null;error.value='';void refresh()})
function returned(){if(document.visibilityState==='visible')void refresh()}
async function copyGift(){if(!order.value?.giftUrl)return;const ok=await copyText(order.value.giftUrl);useToast().show(ok?'Ссылка на подарок скопирована':'Не удалось скопировать ссылку')}
onMounted(()=>{void refresh();window.addEventListener('focus',returned);document.addEventListener('visibilitychange',returned)})
onUnmounted(()=>{window.removeEventListener('focus',returned);document.removeEventListener('visibilitychange',returned)})
</script>
<template>
 <div class="screen">
  <StateMascot :mood="order?.status==='fulfilled'?'happy':'waiting'"/>
  <h1>{{title}}</h1>
  <p v-if="error" role="alert">{{error}}</p>
  <AppCard v-if="order" class="panel">
   <p class="price">{{order.amount}} {{order.currency==='XTR'?'⭐':'USDT'}}</p>
   <p v-if="order.status==='awaiting_key'">Готовим ваш ключ. Повторно платить не нужно.</p>
   <p v-else-if="order.status==='fulfilled'">{{order.kind==='gift'?'Отправьте ссылку тому, кому хотите подарить VPN.':order.kind==='topup'?'Звёзды зачислены на баланс.':'Ваш ключ доступен в профиле.'}}</p>
   <p v-else-if="order.status==='pending'">После оплаты вернитесь сюда и проверьте статус.</p>
   <AppButton v-if="order.status==='pending'&&order.invoiceUrl" block @click="openPayment(order.invoiceUrl)">{{order.method==='usdt'?'Оплатить через CryptoBot':'Оплатить Telegram Stars'}}</AppButton>
   <p v-else-if="order.status==='pending'&&!order.invoiceUrl">Готовим счёт. Нажмите «Проверить ещё раз» через несколько секунд.</p>
   <template v-if="order.giftUrl"><p class="gift-link">{{order.giftUrl}}</p><AppButton block @click="copyGift">Скопировать подарок</AppButton></template>
  </AppCard>
  <AppButton v-if="order?.status!=='fulfilled'" block :loading="busy" @click="refresh">Проверить ещё раз</AppButton>
  <RouterLink :to="{name:'home'}">На главную</RouterLink>
 </div>
</template>
<style scoped>.screen,.panel{display:flex;flex-direction:column;gap:1rem}.screen{align-items:stretch;text-align:center}h1{font-size:1.5rem;font-weight:700}.price{font-size:1.75rem;font-weight:700}.gift-link{overflow-wrap:anywhere;font-size:.85rem}</style>
