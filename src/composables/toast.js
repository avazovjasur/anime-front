import { reactive } from 'vue';

// Очередь уведомлений: показывается по одному через <AppToasts>
export const toastState = reactive({ queue: [], current: null, open: false });
let id = 0;

export function toast(text, { action, icon, timeout = 3500 } = {}) {
  toastState.queue.push({ id: ++id, text, action, icon, timeout });
  if (!toastState.open) next();
}

export function next() {
  toastState.current = toastState.queue.shift() || null;
  toastState.open = !!toastState.current;
}
