<script setup lang="ts">
import { CircleDollarSign, Star, Wallet } from 'lucide-vue-next'
import { computed, type Component } from 'vue'
import type { PaymentMethod } from '@/types/payment'
import { paymentMethodLabel } from '@/utils/format'

const props = withDefaults(
  defineProps<{
    selected: PaymentMethod | null
    balanceDisabled: boolean
    balanceLow: boolean
    hideBalance?: boolean
  }>(),
  {
    hideBalance: false,
  },
)

const emit = defineEmits<{
  select: [method: PaymentMethod]
}>()

const methods: { id: PaymentMethod; title: string; icon: Component }[] = [
  { id: 'balance', title: paymentMethodLabel('balance'), icon: Wallet },
  { id: 'stars', title: paymentMethodLabel('stars'), icon: Star },
  { id: 'usdt', title: paymentMethodLabel('usdt'), icon: CircleDollarSign },
]

const visibleMethods = computed(() =>
  props.hideBalance ? methods.filter((item) => item.id !== 'balance') : methods,
)

function hint(id: PaymentMethod, balanceLow: boolean): string {
  if (id === 'balance' && balanceLow) return 'Недостаточно средств'
  return ''
}
</script>

<template>
  <div class="list" role="radiogroup" aria-label="Способ оплаты">
    <template v-for="item in visibleMethods" :key="item.id">
      <div
        v-if="item.id === 'balance' && balanceDisabled"
        class="method method-disabled"
        aria-disabled="true"
      >
        <span class="method-title">
          <component :is="item.icon" aria-hidden="true" />
          <span>{{ item.title }}</span>
        </span>
        <span v-if="hint(item.id, balanceLow)" class="hint">{{ hint(item.id, balanceLow) }}</span>
      </div>
      <button
        v-else
        type="button"
        class="method"
        :class="{ selected: selected === item.id }"
        role="radio"
        :aria-checked="selected === item.id"
        @click="emit('select', item.id)"
      >
        <span class="method-title">
          <component :is="item.icon" aria-hidden="true" />
          <span>{{ item.title }}</span>
        </span>
      </button>
    </template>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.method {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  width: 100%;
  min-height: $size-button;
  text-align: left;
  @include card($color-surface);

  &:focus-visible {
    outline: $border-width solid $color-ink;
    outline-offset: 0.125rem;
  }
}

.selected {
  background: $color-accent;
}

.method-disabled {
  cursor: default;
  opacity: 0.55;
}

.method-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 700;
  line-height: 1.2;

  :deep(svg) {
    flex-shrink: 0;
    width: 1.25rem;
    height: 1.25rem;
  }
}

.hint {
  flex-shrink: 0;
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.2;
  text-align: right;
}
</style>
