<script setup lang="ts">
import { Moon, Sun } from 'lucide-vue-next'
import { isDark } from '@/lib/darkMode'
</script>

<template>
  <button
    type="button"
    class="icon-btn"
    :title="isDark ? 'Helles Design' : 'Dunkles Design'"
    :aria-label="isDark ? 'Helles Design' : 'Dunkles Design'"
    @click="isDark = !isDark"
  >
    <Sun v-if="isDark" />
    <Moon v-else />
  </button>
</template>
