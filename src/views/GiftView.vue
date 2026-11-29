<script setup lang="ts">
import { computed,ref } from 'vue'
import { useRoute,useRouter } from 'vue-router'
import AppButton from '@/components/common/AppButton.vue'
import { claimGift,commerceMessage } from '@/services/commerce.service'
import { captureError } from '@/services/session'
import giftImage from '@/assets/images/brand/straus-gift.webp'
const route=useRoute(),router=useRouter(),busy=ref(false),error=ref('')
const token=computed(()=>typeof route.query.token==='string'?route.query.token:'')
const requestId=crypto.randomUUID()
async function claim(){if(busy.value)return;busy.value=true;error.value='';try{const result=await claimGift(token.value,requestId);if(result.error)error.value=commerceMessage(result.error);else if(result.order)await router.push({name:'order',params:{id:result.order.id}})}catch(cause){error.value=captureError(cause).message}finally{busy.value=false}}
</script>
<template><div class="screen"><img :src="giftImage" alt="Страус с подарком" width="220" height="294"/><h1>{{token?'Вам подарили STRAUS VPN':'Подарить STRAUS VPN'}}</h1><p>{{token?'Активируйте подарок в своём аккаунте.':'Выберите тариф, оплатите подарок и отправьте получателю личную ссылку.'}}</p><p v-if="error" role="alert">{{error}}</p><AppButton v-if="token" block :loading="busy" @click="claim">Активировать подарок</AppButton><RouterLink v-else class="choose" :to="{name:'tariffs',query:{gift:'1'}}">Выбрать подарок ↗</RouterLink></div></template>
<style scoped lang="scss">@use '@/assets/styles/abstracts/mixins' as *;.screen{display:flex;flex-direction:column;gap:1rem;text-align:center}.screen img{object-fit:contain;align-self:center}h1{font-size:1.5rem;font-weight:700}.choose{@include button-accent;padding:1rem;font-weight:700}</style>
