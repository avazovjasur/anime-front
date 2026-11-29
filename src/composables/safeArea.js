import { reactive } from 'vue';

// Безопасные зоны экрана (чёлка/Dynamic Island, закругления, полоска «домой»).
// Значения берём из CSS-переменных --sat/--sar/--sab/--sal (= env(safe-area-inset-*), см. main.css):
// нужны в JS, чтобы шапка и нижнее меню занимали в раскладке ровно столько места, сколько видно.
// На телефонах без выреза и закруглений (большинство Samsung) всё по нулям — ничего не меняется.
export const safe = reactive({ top: 0, right: 0, bottom: 0, left: 0 });

let probe = null;
function measure() {
  if (typeof document === 'undefined' || !document.body) return;
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:var(--sat) var(--sar) var(--sab) var(--sal)';
    document.body.appendChild(probe);
  }
  const cs = getComputedStyle(probe);
  safe.top = parseFloat(cs.paddingTop) || 0;
  safe.right = parseFloat(cs.paddingRight) || 0;
  safe.bottom = parseFloat(cs.paddingBottom) || 0;
  safe.left = parseFloat(cs.paddingLeft) || 0;
}

if (typeof window !== 'undefined') {
  const later = () => { measure(); setTimeout(measure, 350); }; // iOS обновляет зоны чуть позже поворота
  window.addEventListener('resize', later, { passive: true });
  window.addEventListener('orientationchange', later);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', measure, { once: true });
  else measure();
}

export const remeasureSafe = measure;
