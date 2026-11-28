<script setup lang="ts">
import StateMascot from '@/components/common/StateMascot.vue'
</script>

<template>
  <section class="screen not-found" aria-labelledby="not-found-title">
    <StateMascot mood="sad" />
    <p class="code" aria-hidden="true">404</p>
    <h1 id="not-found-title">Страница не найдена</h1>
    <p class="description">Возможно, адрес указан неверно или страница была удалена.</p>
    <RouterLink class="home-link" :to="{ name: 'home' }">На главную</RouterLink>
  </section>
</template>

<style scoped lang="scss">
@use '@/assets/styles/abstracts/variables' as *;
@use '@/assets/styles/abstracts/mixins' as *;
.not-found { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem; min-width: 0; padding-block: 2rem; text-align: center; }
.code { color: #2873b2; font-size: 3rem; font-weight: 700; line-height: 1; }
h1 { font-size: 1.5rem; font-weight: 700; line-height: 1.2; }
.description { max-width: 19rem; color: #456177; font-size: 0.875rem; line-height: 1.5; }
.home-link { display: inline-flex; align-items: center; justify-content: center; padding: 1rem; margin-bottom: $button-edge; font-weight: 700; text-decoration: none; @include button-accent; @include button-press; }
.home-link:focus-visible { outline: $border-width solid $color-ink; outline-offset: 0.25rem; }
</style>
