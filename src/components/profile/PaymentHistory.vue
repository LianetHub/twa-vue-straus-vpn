<script setup lang="ts">
import { computed } from 'vue'
import AppBadge from '@/components/common/AppBadge.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ScreenState from '@/components/common/ScreenState.vue'
import { usePaymentStore } from '@/stores/payment'
import {
  formatPaymentDate,
  formatRub,
  historyMethodLabel,
  paymentStatusLabel,
  paymentStatusTone,
} from '@/utils/format'

const paymentStore = usePaymentStore()

const showLoader = computed(
  () =>
    paymentStore.history.length === 0 &&
    !paymentStore.historyLoaded &&
    paymentStore.historyError === null,
)

const loadError = computed(() =>
  paymentStore.historyLoaded || paymentStore.history.length > 0
    ? null
    : paymentStore.historyError?.kind ?? null,
)

const showEmpty = computed(
  () => paymentStore.historyLoaded && paymentStore.history.length === 0,
)

function reload() {
  void paymentStore.fetchHistory()
}
</script>

<template>
  <section class="history">
    <h2 class="title">История платежей</h2>
    <ScreenState
      :loading="showLoader"
      :error="loadError"
      :empty="showEmpty"
      :retrying="paymentStore.historyLoading"
      @retry="reload"
    >
      <ul class="list">
        <li v-for="item in paymentStore.history" :key="item.id" class="row">
          <div class="row-copy">
            <p class="date">{{ formatPaymentDate(item.createdAt) ?? '—' }}</p>
            <p class="tariff">{{ item.tariffTitle }}</p>
            <p class="meta">
              {{ formatRub(item.amountRub) }} · {{ historyMethodLabel(item.method) }}
            </p>
          </div>
          <AppBadge :tone="paymentStatusTone(item.status)">
            {{ paymentStatusLabel(item.status) }}
          </AppBadge>
        </li>
      </ul>
      <template #empty>
        <EmptyState
          title="Платежей пока нет"
          description="Оплаченные тарифы появятся в этом списке."
        />
      </template>
    </ScreenState>
  </section>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.history {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}

.title {
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.2;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  min-width: 0;
  @include card($color-surface);
}

.row-copy {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}

.date,
.tariff,
.meta {
  margin: 0;
  line-height: 1.3;
}

.date {
  font-size: 0.75rem;
}

.tariff {
  font-weight: 700;
  overflow-wrap: anywhere;
}

.meta {
  font-size: 0.875rem;
}
</style>
