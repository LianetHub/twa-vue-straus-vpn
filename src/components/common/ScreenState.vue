<script setup lang="ts">
import { computed } from 'vue'
import AppButton from '@/components/common/AppButton.vue'
import StateMascot from '@/components/common/StateMascot.vue'
import type { ErrorKind } from '@/types/error'
import { errorMessage } from '@/utils/error-messages'

const props = withDefaults(
  defineProps<{
    loading?: boolean
    error?: ErrorKind | null
    empty?: boolean
    retrying?: boolean
    fill?: boolean
  }>(),
  {
    loading: false,
    error: null,
    empty: false,
    retrying: false,
    fill: false,
  },
)

defineEmits<{
  retry: []
}>()

const message = computed(() => (props.error ? errorMessage(props.error) : ''))
</script>

<template>
  <div v-if="loading" class="state" :class="{ fill }" role="status" aria-live="polite">
    <StateMascot mood="waiting" />
    <p class="message">Загружаем данные…</p>
    <p class="hint">Страус уже в пути. Ещё немного.</p>
  </div>
  <div v-else-if="error" class="state" :class="{ fill }">
    <StateMascot :mood="retrying ? 'waiting' : 'sad'" />
    <p class="message" role="alert">{{ message }}</p>
    <AppButton :loading="retrying" @click="$emit('retry')">Повторить</AppButton>
  </div>
  <slot v-else-if="empty" name="empty" />
  <slot v-else />
</template>

<style scoped lang="scss">
.state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
  padding-block: 2rem;
  text-align: center;
}

.message {
  margin: 0;
  font-weight: 700;
  line-height: 1.3;
}
.state.fill { flex: 1; justify-content: center; }
.hint { margin: 0; color: #456177; font-size: 0.875rem; }
</style>
