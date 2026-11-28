<script setup lang="ts">
import AccountState from '@/components/common/AccountState.vue'
import AppButton from '@/components/common/AppButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import BrandHero from '@/components/common/BrandHero.vue'
import ReferralLinkCard from '@/components/referrals/ReferralLinkCard.vue'
import { openBot } from '@/services/bot'
</script>

<template>
  <div class="screen">
    <h1 class="title">Партнёрам</h1>
    <BrandHero compact>Хорошая связь<br />объединяет</BrandHero>
    <AccountState>
      <ReferralLinkCard />
      <AppCard class="panel">
        <p>Приглашайте друзей по своей ссылке. Бонусный баланс и условия начисления смотрите в боте.</p>
        <p>Обмен бонусов на VPN-ключ также проходит в боте.</p>
        <AppButton block @click="openBot">Открыть бонусы в боте</AppButton>
      </AppCard>
    </AccountState>
  </div>
</template>

<style scoped lang="scss">
.screen, .panel { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
.title { font-size: 1.5rem; font-weight: 700; }
</style>
