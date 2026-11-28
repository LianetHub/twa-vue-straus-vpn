<script setup lang="ts">
import AppButton from '@/components/common/AppButton.vue'
defineProps<{ loading?: boolean }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="banner" role="status">
    <p>Слабый интернет или нет сети</p>
    <AppButton variant="secondary" :loading="loading" @click="$emit('retry')">Обновить</AppButton>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;

.banner {
  position: sticky;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
  top: 0;
  z-index: $z-offline;
  margin: 0 0 0.75rem;
  padding: 0.625rem 0.75rem;
  border-radius: $radius-button;
  background: $color-danger;
  color: $color-ink;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
}
</style>
