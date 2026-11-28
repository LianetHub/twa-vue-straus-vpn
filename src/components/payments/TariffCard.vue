<script setup lang="ts">
import { computed } from 'vue'
import type { Tariff } from '@/types/payment'
import { formatRub, formatUsdt } from '@/utils/format'

const props = defineProps<{
  tariff: Tariff
  selected: boolean
  showUsdt: boolean
}>()

const emit = defineEmits<{
  select: []
}>()

const struck = computed(() => props.tariff.priceRub !== props.tariff.discountPriceRub)
</script>

<template>
  <button
    type="button"
    class="tariff"
    :class="{ selected }"
    :aria-pressed="selected"
    @click="emit('select')"
  >
    <span class="period">{{ tariff.title }}</span>
    <span class="prices">
      <span v-if="struck" class="old">{{ formatRub(tariff.priceRub) }}</span>
      <span class="price">{{ formatRub(tariff.discountPriceRub) }}</span>
      <span v-if="showUsdt" class="usdt">{{ formatUsdt(tariff.priceUsdt) }}</span>
    </span>
  </button>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.tariff {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  width: 100%;
  text-align: left;
  cursor: pointer;
  @include card($color-surface);

  &:focus-visible {
    outline: $border-width solid $color-ink;
    outline-offset: 0.125rem;
  }
}

.selected {
  background: $color-accent;
}

.period {
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
}

.prices {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.125rem;
}

.old {
  font-size: 0.875rem;
  font-weight: 500;
  line-height: 1.2;
  text-decoration: line-through;
  opacity: 0.7;
}

.price {
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1;
}

.usdt {
  font-size: 0.875rem;
  font-weight: 700;
  line-height: 1.2;
}
</style>
