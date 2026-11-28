<script setup lang="ts">
import AppCard from '@/components/common/AppCard.vue'
</script>

<template>
  <AppCard tone="accent" class="panel">
    <p class="status">Подписка неактивна</p>
    <p class="offer">Купите тариф, чтобы пользоваться VPN.</p>
    <p class="note">Подключение появится после оплаты.</p>
    <RouterLink class="buy" :to="{ name: 'tariffs' }">Выбрать тариф</RouterLink>
  </AppCard>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.panel {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.75rem;
}

.status {
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
}

.offer,
.note {
  line-height: 1.3;
}

.note {
  font-size: 0.875rem;
}

.buy {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: $size-button;
  margin-top: 0.25rem;
  margin-bottom: $button-edge;
  padding: 0.75rem 1rem;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  cursor: pointer;
  @include button-accent;
  @include button-press;

  &:focus-visible {
    outline: $border-width solid $color-ink;
    outline-offset: 0.125rem;
  }
}
</style>
