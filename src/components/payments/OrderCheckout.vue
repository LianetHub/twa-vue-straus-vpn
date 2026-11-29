<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppModal from '@/components/common/AppModal.vue'
import AppButton from '@/components/common/AppButton.vue'
import { createOrder, commerceMessage } from '@/services/commerce.service'
import { captureError } from '@/services/session'
import type { OrderInput } from '@/types/commerce'
import { checkoutRequest, finishCheckoutRequest } from '@/utils/checkout-request'

const props=defineProps<{input:OrderInput|null;title:string;price:string}>()
const emit=defineEmits<{close:[]}>()
const router=useRouter()
const busy=ref(false),error=ref('')
let requestId: string=crypto.randomUUID()
watch(()=>props.input,input=>{if(input) requestId=checkoutRequest(input);error.value=''})
async function submit() {
 if(!props.input||busy.value)return
 busy.value=true;error.value=''
 try {
  const result=await createOrder(props.input,requestId)
  if(result.error){error.value=commerceMessage(result.error);finishCheckoutRequest();requestId=checkoutRequest(props.input)}
  else if(result.order){finishCheckoutRequest();emit('close');await router.push({name:'order',params:{id:result.order.id}})}
 } catch(cause){error.value=captureError(cause).message}
 finally{busy.value=false}
}
</script>
<template>
 <AppModal :open="input!==null" :title="title" :persistent="busy" @close="!busy&&emit('close')">
  <p>Сумма к оплате</p><p class="price">{{price}}</p>
  <p v-if="error" role="alert">{{error}}</p>
  <template #footer><AppButton block :loading="busy" @click="submit">{{input?.method==='balance'?'Оплатить с баланса':'Создать счёт'}}</AppButton></template>
 </AppModal>
</template>
<style scoped>.price{font-size:2rem;font-weight:700;margin:1rem 0}</style>
