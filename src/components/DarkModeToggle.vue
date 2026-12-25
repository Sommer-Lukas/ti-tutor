<script setup lang="ts">
import { Moon, Sun } from 'lucide-vue-next'
import { isDark } from '@/lib/darkMode'
import { tr } from '@/lib/i18n'
</script>

<template>
  <button
    type="button"
    class="icon-btn"
    :title="isDark ? tr('Helles Design', 'Light theme') : tr('Dunkles Design', 'Dark theme')"
    :aria-label="isDark ? tr('Helles Design', 'Light theme') : tr('Dunkles Design', 'Dark theme')"
    @click="isDark = !isDark"
  >
    <Sun v-if="isDark" />
    <Moon v-else />
  </button>
</template>
