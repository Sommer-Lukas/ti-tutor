/**
 * i18n.ts — German and English.
 *
 * Both versions of a text stand next to each other in the code: tr('Ja', 'Yes').
 * Reading `language` inside makes every template and computed value follow a switch.
 */

import { ref } from 'vue'

export type Language = 'de' | 'en'

const STORAGE_KEY = 'language'

function initialLanguage(): Language {
  if (typeof window === 'undefined') return 'de'
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'de' || saved === 'en') return saved
  } catch {
    // Without storage the browser's language decides every time.
  }
  // Search engines ask for English everywhere, but this address is the German page.
  if (/bot|crawl|spider/i.test(navigator.userAgent)) return 'de'
  return navigator.language.toLowerCase().startsWith('de') ? 'de' : 'en'
}

export const language = ref<Language>(initialLanguage())

const showLanguage = () => {
  if (typeof document === 'undefined') return
  document.documentElement.lang = language.value
  document.title = tr(
    'Stateflow: Automaten-Simulator für DEA, NEA, PDA und TM',
    'Stateflow: Automata simulator for DFA, NFA, PDA and TM',
  )
}

export function setLanguage(value: Language) {
  language.value = value
  showLanguage()
  try {
    localStorage.setItem(STORAGE_KEY, value)
  } catch (error) {
    console.error('Failed to save the language:', error)
  }
}

export const tr = (german: string, english: string): string => (language.value === 'de' ? german : english)

/** Numbers in fixed texts are written with a German comma. */
export const decimal = (text: string) => tr(text, text.replace(',', '.'))

showLanguage()
