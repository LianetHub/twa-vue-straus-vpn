<script setup lang="ts">
import { Calendar, CreditCard, Gift, Plus, Smartphone } from 'lucide-vue-next'
import { computed, ref } from 'vue'
import ostrichUrl from '@/assets/images/ostrich.png'
import AppCard from '@/components/common/AppCard.vue'
import { remainingDays, type Subscription } from '@/types/subscription'
import { formatUntil } from '@/utils/format'
import { daysLeftLabel } from '@/utils/plural'

const props = defineProps<{
  subscription: Subscription
}>()

const ostrichFailed = ref(false)

const days = computed(() => remainingDays(props.subscription.endsAt))
const until = computed(() =>
  props.subscription.endsAt ? formatUntil(props.subscription.endsAt) : null,
)
const caption = computed(() => (days.value === null ? '' : daysLeftLabel(days.value)))
</script>

<template>
  <AppCard tone="accent" class="panel">
    <img
      v-if="!ostrichFailed"
      class="ostrich"
      :src="ostrichUrl"
      alt=""
      draggable="false"
      @error="ostrichFailed = true"
    />
    <p class="status">Подписка активна</p>
    <div v-if="days !== null" class="term">
      <p class="days">{{ days }}</p>
      <p class="caption">{{ caption }}</p>
    </div>
    <p v-if="until" class="until">
      <Calendar aria-hidden="true" />
      <span>{{ until }}</span>
    </p>
    <div class="devices">
      <p class="devices-label">
        <Smartphone aria-hidden="true" />
        <span>Устройства</span>
      </p>
      <div class="devices-count">
        <p class="devices-figure">
          <span class="devices-connected">{{ subscription.devicesConnected }}</span>
          <span class="devices-limit">из {{ subscription.deviceLimit }}</span>
        </p>
        <p class="devices-hint">устройств подключено</p>
      </div>
    </div>
    <div class="actions">
      <RouterLink class="connect" :to="{ name: 'profile', hash: '#connect' }">
        <Plus aria-hidden="true" />
        <span>Подключить устройство</span>
      </RouterLink>
      <RouterLink class="manage" :to="{ name: 'tariffs' }">
        <CreditCard aria-hidden="true" />
        <span>Продлить подписку</span>
      </RouterLink>
      <RouterLink class="manage" :to="{ name: 'gift' }">
        <Gift aria-hidden="true" />
        <span>Подарить подписку</span>
      </RouterLink>
    </div>
  </AppCard>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.panel {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.ostrich {
  position: absolute;
  top: 1rem;
  right: 1rem;
  width: 4rem;
  height: 4rem;
  object-fit: contain;
  pointer-events: none;
}

.status {
  max-width: calc(100% - 4.5rem);
  font-size: 1.125rem;
  font-weight: 700;
  line-height: 1.2;
}

.term {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.days {
  font-size: $font-size-display;
  font-weight: 700;
  line-height: 0.85;
}

.caption {
  font-size: 1.125rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  line-height: 1.2;
  text-transform: uppercase;
}

.until {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 700;

  :deep(svg) {
    flex-shrink: 0;
    width: 1.125rem;
    height: 1.125rem;
  }
}

.devices {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-width: 0;
  @include card($color-surface);
}

.devices-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 700;

  :deep(svg) {
    flex-shrink: 0;
    width: 1.5rem;
    height: 1.5rem;
  }
}

.devices-count {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.25rem;
  max-width: 100%;
  margin-left: auto;
}

.devices-figure {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
  font-weight: 700;
  line-height: 1;
}

.devices-connected {
  font-size: 1.75rem;
  line-height: 1;
}

.devices-limit {
  font-size: 1rem;
}

.devices-hint {
  font-size: 0.75rem;
  font-weight: 500;
  line-height: 1.2;
}

.actions {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.connect,
.manage {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-height: $size-button;
  padding: 0.75rem 1rem;
  font-weight: 700;
  line-height: 1.2;
  text-align: center;
  cursor: pointer;

  :deep(svg) {
    flex-shrink: 0;
    width: 1.25rem;
    height: 1.25rem;
  }

  &:focus-visible {
    outline: $border-width solid $color-ink;
    outline-offset: 0.125rem;
  }
}

.connect {
  margin-bottom: $button-edge;
  @include button-accent;
  @include button-press;
}

.manage {
  border-radius: $radius-button;
  background: $color-surface;
  @include neo-stroke;

  &:active {
    opacity: 0.7;
  }
}
</style>
