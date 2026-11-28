<script setup lang="ts">
import wordmarkUrl from '@/assets/images/brand/straus-wordmark.webp'
import { Plus } from 'lucide-vue-next'
defineProps<{ name: string; balanceStars: number | null; balanceLoading?: boolean }>()
</script>

<template>
  <header class="header">
    <div class="header-card">
      <RouterLink v-if="balanceLoading || balanceStars !== null" class="balance" :to="{ name: 'topup' }" aria-label="Пополнить баланс">
        <span class="balance-label">Баланс</span>
        <span class="balance-row">
          <span v-if="balanceLoading" class="balance-skeleton" role="status" aria-label="Загружаем баланс" />
          <span v-else class="balance-value">{{ balanceStars?.toLocaleString('ru-RU') }}</span>
          <span class="star" aria-hidden="true">⭐</span>
          <Plus class="plus" aria-hidden="true" />
        </span>
      </RouterLink>
      <div class="brand">
        <RouterLink class="brand-mark" :to="{ name: 'home' }" aria-label="STRAUS VPN — на главную">
          <img class="wordmark" :src="wordmarkUrl" alt="STRAUS VPN" width="1200" height="230" />
        </RouterLink>
        <p v-if="name" class="name">{{ name }}</p>
      </div>
    </div>
  </header>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
.header {
  flex-shrink: 0;
  position: sticky;
  top: 0;
  z-index: $z-header;
  margin-inline: -$space-screen;
  margin-bottom: $space-screen;
  padding: calc(#{$space-screen} + var(--inset-top)) $space-screen 0.25rem;
  background: transparent;
  pointer-events: none;
}
.header-card {
  pointer-events: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.625rem;
  min-height: $size-header;
  padding: 0.625rem 0.75rem;
  border: 0.0625rem solid $color-outline;
  border-radius: $radius-card;
  background: $color-surface;
}
.balance { display: flex; flex-direction: column; justify-content: center; gap: 0.2rem; flex-shrink: 0; min-height: 2.75rem; max-width: 50%; padding: 0.4rem 0.625rem; border: 0.0625rem solid #e4c02e; border-radius: 0.875rem; background: $color-accent; color: $color-ink; text-decoration: none; transition: background 0.15s, transform 0.15s; }
.balance:hover { background: #ffe56b; }
.balance:active { transform: translateY(0.0625rem); }
.balance:focus-visible { outline: $border-width solid $color-ink; outline-offset: 0.125rem; }
.balance-label { font-size: 0.625rem; font-weight: 500; line-height: 1; }
.balance-row { display: flex; align-items: center; gap: 0.3rem; min-width: 0; }
.balance-value { min-width: 1.75rem; font-size: 1rem; font-weight: 700; line-height: 1.2; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.balance-skeleton { display: block; width: 1.75rem; height: 1.2rem; border-radius: 0.3rem; background: #b8971a33; animation: balance-pulse 1.2s ease-in-out infinite; }
@keyframes balance-pulse { 50% { opacity: 0.4; } }
@media (prefers-reduced-motion: reduce) { .balance-skeleton { animation: none; } }
.star { font-size: 0.8rem; }
.plus { flex-shrink: 0; width: 1rem; height: 1rem; stroke-width: 2.5; }
.brand { display: flex; flex: 1; min-width: 0; flex-direction: column; align-items: flex-end; gap: 0.4rem; }
.brand-mark { display: flex; align-items: center; width: 10rem; max-width: 100%; min-height: 2.75rem; border-radius: 0.375rem; }
.brand-mark:focus-visible { outline: $border-width solid $color-ink; outline-offset: 0.25rem; }
.wordmark { display: block; width: 100%; height: auto; }
.name {
  margin: 0;
  max-width: 100%;
  overflow: hidden;
  color: #456177;
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.1;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
