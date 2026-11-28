<script setup lang="ts">
import { onMounted, useId, useTemplateRef } from 'vue'

const model = defineModel<string>({ default: '' })

const props = withDefaults(
  defineProps<{
    label?: string
    error?: string
    placeholder?: string
    type?: string
    inputmode?: 'none' | 'text' | 'decimal' | 'numeric' | 'tel' | 'search' | 'email' | 'url'
    disabled?: boolean
    name?: string
    autofocus?: boolean
  }>(),
  {
    type: 'text',
    disabled: false,
    autofocus: false,
  },
)

const inputRef = useTemplateRef<HTMLInputElement>('input')

onMounted(() => {
  if (!props.autofocus || props.disabled) return
  inputRef.value?.focus({ preventScroll: true })
})

const fieldId = useId()
const errorId = `${fieldId}-error`
</script>

<template>
  <div class="field">
    <label v-if="label" class="field-label" :for="fieldId">{{ label }}</label>
    <div class="field-control" :class="{ 'field-invalid': error }">
      <input
        :id="fieldId"
        ref="input"
        v-model="model"
        class="field-input"
        :type="type"
        :name="name"
        :placeholder="placeholder"
        :inputmode="inputmode"
        :disabled="disabled"
        :autofocus="autofocus"
        :aria-invalid="error ? true : undefined"
        :aria-describedby="error ? errorId : undefined"
      />
      <span v-if="$slots.suffix" class="field-suffix">
        <slot name="suffix" />
      </span>
    </div>
    <p v-if="error" :id="errorId" class="field-error">{{ error }}</p>
  </div>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;

.field {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.field-label {
  font-size: 0.875rem;
  font-weight: 700;
}

.field-control {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: $size-button;
  padding-inline: 0.75rem;
  border-radius: $radius-button;
  background: $color-surface;
  @include neo-stroke;

  &:focus-within {
    outline: $border-width solid $color-ink;
    outline-offset: 0.125rem;
  }
}

.field-invalid {
  background: $color-danger;
}

.field-input {
  width: 100%;
  min-width: 0;
  border: 0;
  background: transparent;
  color: inherit;
  outline: none;

  &::placeholder {
    color: $color-ink;
    opacity: 0.45;
  }
}

.field-suffix {
  display: inline-flex;
  flex-shrink: 0;
  color: inherit;
  font-weight: 700;

  :deep(svg) {
    width: 1.25rem;
    height: 1.25rem;
    stroke: currentColor;
  }
}

.field-error {
  color: $color-ink;
  font-size: 0.75rem;
  font-weight: 700;
}
</style>
