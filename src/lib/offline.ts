/** offline.ts — Use without internet and installation as an app. */

import { ref } from 'vue'

/** Chrome and Edge offer the installation through this event; other browsers have it in their menu. */
interface InstallEvent extends Event {
  prompt(): Promise<unknown>
}

export const isOfflineReady = ref(false)
export const installEvent = ref<InstallEvent | null>(null)

export function enableOffline() {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Otherwise the browser would show its own banner on phones.
    event.preventDefault()
    installEvent.value = event as InstallEvent
  })
  window.addEventListener('appinstalled', () => (installEvent.value = null))
  if (!('serviceWorker' in navigator)) return
  const register = async () => {
    try {
      await navigator.serviceWorker.register('/sw.js')
      await navigator.serviceWorker.ready
      isOfflineReady.value = true
    } catch (error) {
      console.error('Offline use is not available:', error)
    }
  }
  // Storing the files must not slow down the first visit.
  if (document.readyState === 'complete') void register()
  else window.addEventListener('load', register, { once: true })
}

export async function install() {
  const event = installEvent.value
  // The event can only be used once.
  installEvent.value = null
  await event?.prompt()
}
