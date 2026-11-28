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
    <h1 class="title">Профиль</h1>
    <AccountState><VpnKeyCard /><ConnectionGuide /></AccountState>
  </div>
</template>

<style scoped lang="scss">
.screen { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
.title { font-size: 1.5rem; font-weight: 700; }
</style>
