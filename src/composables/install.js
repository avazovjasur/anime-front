import { ref, computed } from 'vue';

// Установка сайта как приложения (экран «Домой»): так он открывается без панелей браузера,
// и плеер на весь экран занимает действительно весь экран. На iPhone это единственный способ —
// убрать панели в обычной вкладке iOS сайту не позволяет.

export const isIOS =
  typeof navigator !== 'undefined' &&
  (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

export const isStandalone = () =>
  typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);

// Android/Chrome: системное окно установки (сохраняем событие, чтобы показать его по кнопке)
const deferred = ref(null);
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred.value = e;
  });
  window.addEventListener('appinstalled', () => (deferred.value = null));
}

export const installOpen = ref(false);
export const canPrompt = computed(() => !!deferred.value);

export async function promptInstall() {
  const e = deferred.value;
  if (!e) return false;
  e.prompt();
  const r = await e.userChoice.catch(() => null);
  deferred.value = null;
  return r?.outcome === 'accepted';
}
