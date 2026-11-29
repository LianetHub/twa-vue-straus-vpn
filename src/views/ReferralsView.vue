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
    <AccountState v-slot="{ account }">
      <ReferralLinkCard />
      <AppCard class="panel">
        <p>Приглашайте друзей по своей ссылке. Бонусы за их первую оплаченную подписку поступают на баланс STRAUS VPN.</p>
        <template v-if="account.referrals.invited !== undefined">
          <p>Приглашено: <strong>{{ account.referrals.invited }}</strong></p>
          <p v-if="account.referrals.paid !== undefined">Оплатили: <strong>{{ account.referrals.paid }}</strong></p>
          <p v-if="account.referrals.accruedStars !== undefined">Начислено: <strong>{{ account.referrals.accruedStars }} ⭐</strong></p>
          <RouterLink v-if="account.capabilities?.commerce" :to="{name:'tariffs'}">Оплатить тариф бонусами ↗</RouterLink>
        </template>
        <AppButton v-else block @click="openBot">Открыть бонусы в боте</AppButton>
      </AppCard>
    </AccountState>
  </div>
</template>

<style scoped lang="scss">
.screen, .panel { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
.title { font-size: 1.5rem; font-weight: 700; }
</style>
