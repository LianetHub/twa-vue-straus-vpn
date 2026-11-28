<script setup lang="ts">
import { computed } from 'vue'
import AccountState from '@/components/common/AccountState.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import { useAccountStore } from '@/stores/account'
import { openBot } from '@/services/bot'
import BrandHero from '@/components/common/BrandHero.vue'
import RefreshButton from '@/components/common/RefreshButton.vue'

const store = useAccountStore()
const keyAvailable = computed(() => store.snapshot?.subscription.keyState === 'available')
</script>

<template>
  <div class="home">
  <BrandHero />
  <AccountState v-slot="{ account }">
    <AppCard tone="accent" class="panel">
      <h1 class="title">Ваш VPN</h1>
      <p v-if="!account.clientFound">Откройте бот и нажмите «Начать», чтобы пользоваться сервисом.</p>
      <p v-else-if="keyAvailable">Ваш сохранённый ключ доступен в профиле.</p>
      <p v-else>Ваш ключ и сведения о подписке доступны в боте.</p>
      <p class="note">Срок действия подписки здесь пока не отображается.</p>
      <div class="devices">
        <span>До 2 устройств одновременно</span>
        <span class="note">Условие тарифов STRAUS VPN</span>
      </div>
      <RouterLink v-if="keyAvailable" class="connect" :to="{ name: 'profile', hash: '#connect' }">Открыть VPN-ключ</RouterLink>
      <AppButton v-else block @click="openBot">Открыть бот</AppButton>
      <RefreshButton :loading="store.loading" @click="store.fetch(true)" />
      <RouterLink class="tariffs" :to="{ name: 'tariffs' }">Посмотреть тарифы</RouterLink>
    </AppCard>
  </AccountState>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;
.panel { position: relative; display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
.home { display: flex; flex-direction: column; gap: 1rem; }
.title { font-size: 1.5rem; font-weight: 700; letter-spacing: -0.03em; }
.note { font-size: 0.875rem; line-height: 1.4; color: #456177; }
.devices { display: flex; flex-direction: column; gap: 0.35rem; @include card($color-surface); }
.connect { display: block; padding: 1rem; margin-bottom: $button-edge; text-align: center; font-weight: 700; @include button-accent; @include button-press; }
.tariffs { text-align: center; text-decoration: underline; font-weight: 700; }
</style>
