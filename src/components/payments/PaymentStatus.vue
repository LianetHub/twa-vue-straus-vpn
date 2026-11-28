<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import AppCard from '@/components/common/AppCard.vue'
import { openLink } from '@/services/telegram'
import type { Payment } from '@/types/payment'
import { formatRub, formatUsdt } from '@/utils/format'

const props = defineProps<{
  payment: Payment
  checking: boolean
}>()

const emit = defineEmits<{
  refresh: []
  retry: []
  choose: []
  home: []
}>()

const copy = computed(() => {
  switch (props.payment.status) {
    case 'pending':
      return {
        title: 'Ожидаем оплату',
        note: 'Завершите оплату по ссылке, затем проверьте статус.',
        action: 'Проверить статус',
        kind: 'refresh' as const,
      }
    case 'processing':
      return {
        title: 'Платёж обрабатывается',
        note: 'Обычно это занимает немного времени.',
        action: 'Проверить статус',
        kind: 'refresh' as const,
      }
    case 'succeeded':
      return {
        title: 'Оплата прошла',
        note: 'Подписка и баланс обновляются.',
        action: 'На главную',
        kind: 'home' as const,
      }
    case 'failed':
      return props.payment.method === 'balance'
        ? {
            title: 'Недостаточно средств',
            note: 'На балансе не хватает суммы этого тарифа.',
            action: 'Повторить',
            kind: 'retry' as const,
          }
        : {
            title: 'Оплата не прошла',
            note: 'Деньги не списаны. Можно попробовать ещё раз.',
            action: 'Повторить',
            kind: 'retry' as const,
          }
    case 'cancelled':
      return {
        title: 'Платёж отменён',
        note: 'Списания не было.',
        action: 'Выбрать тариф',
        kind: 'choose' as const,
      }
    case 'status_unknown':
      return {
        title: 'Не удалось получить статус',
        note: 'Проверьте ещё раз через несколько секунд.',
        action: 'Проверить ещё раз',
        kind: 'refresh' as const,
      }
  }
})

const amount = computed(() =>
  props.payment.method === 'usdt' && props.payment.amountUsdt !== null
    ? formatUsdt(props.payment.amountUsdt)
    : formatRub(props.payment.amountRub),
)

const payUrl = computed(() =>
  props.payment.status === 'pending' ? props.payment.payUrl : null,
)

function openPay() {
  if (payUrl.value) openLink(payUrl.value)
}

function onAction() {
  if (copy.value.kind === 'refresh') emit('refresh')
  else if (copy.value.kind === 'retry') emit('retry')
  else if (copy.value.kind === 'choose') emit('choose')
  else emit('home')
}
</script>

<template>
  <AppCard tone="accent" class="panel">
    <p class="title">{{ copy.title }}</p>
    <p class="note">{{ copy.note }}</p>
    <p class="meta">{{ payment.tariffTitle }} · {{ amount }}</p>
    <div class="actions">
      <AppButton v-if="payUrl" variant="secondary" block @click="openPay">
        Перейти к оплате
      </AppButton>
      <AppButton block :loading="checking && copy.kind === 'refresh'" @click="onAction">
        {{ copy.action }}
      </AppButton>
    </div>
  </AppCard>
</template>

<style scoped lang="scss">
.panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.title {
  font-size: 1.5rem;
  font-weight: 700;
  line-height: 1.2;
}

.note {
  font-weight: 500;
}

.meta {
  font-weight: 700;
}

.actions {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
</style>
