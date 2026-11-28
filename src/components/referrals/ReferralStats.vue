<script setup lang="ts">
import { computed } from 'vue'
import AppCard from '@/components/common/AppCard.vue'
import { useReferralStore } from '@/stores/referral'
import { REFERRAL_REWARD_LABEL } from '@/types/referral'
import { formatRub } from '@/utils/format'

const referralStore = useReferralStore()

const stats = computed(() => referralStore.stats)

// Подпись ставки из константы. Процент считает сервер, клиент платежи не умножает.
const rewardLabel = REFERRAL_REWARD_LABEL
</script>

<template>
  <AppCard v-if="stats" class="panel">
    <dl class="grid">
      <div class="item">
        <dt>Приглашено</dt>
        <dd>{{ stats.invited }}</dd>
      </div>
      <div class="item">
        <dt>Совершили оплату</dt>
        <dd>{{ stats.paid }}</dd>
      </div>
      <div class="item">
        <dt>Начислено</dt>
        <dd>{{ formatRub(stats.accruedRub) }}</dd>
      </div>
      <div class="item">
        <dt>Доступно к выводу</dt>
        <dd>{{ formatRub(stats.availableRub) }}</dd>
      </div>
    </dl>
    <p class="rate">Ставка вознаграждения {{ rewardLabel }}</p>
  </AppCard>
</template>

<style scoped lang="scss">
.panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
}

.grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
  margin: 0;
}

.item {
  min-width: 0;
}

.item dt {
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.3;
}

.item dd {
  margin: 0.25rem 0 0;
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.1;
  overflow-wrap: anywhere;
}

.rate {
  margin: 0;
  font-weight: 700;
  line-height: 1.3;
}
</style>
