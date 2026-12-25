<!-- LanguageToggle.vue — Switches between German and English. -->

<script setup lang="ts">
import { language, setLanguage, tr } from '@/lib/i18n'
</script>

<template>
  <button
    type="button"
    class="icon-btn text-xs font-semibold"
    :title="tr('Switch to English', 'Auf Deutsch umstellen')"
    :aria-label="tr('Switch to English', 'Auf Deutsch umstellen')"
    :lang="tr('en', 'de')"
    @click="setLanguage(language === 'de' ? 'en' : 'de')"
  >
    {{ tr('EN', 'DE') }}
  </button>
</template>
