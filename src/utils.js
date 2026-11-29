export const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(sec).padStart(2, '0');
};

export const plural = (n, one, few, many) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
};

export const ago = (ts) => {
  const d = (Date.now() - ts) / 1000;
  if (d < 60) return 'только что';
  if (d < 3600) return Math.floor(d / 60) + ' мин назад';
  if (d < 86400) return Math.floor(d / 3600) + ' ч назад';
  const days = Math.floor(d / 86400);
  return days + ' ' + plural(days, 'день', 'дня', 'дней') + ' назад';
};

export const score = (r) => {
  const v = r?.shiki || r?.mal || r?.lib_rating;
  return v ? Number(v).toFixed(1) : '';
};

export const scoreColor = (v) => (v >= 8 ? 'success' : v >= 7 ? 'warning' : 'grey');

export const ECCHI = 23;

// Что предложить по тайтлу: какую серию смотреть, с какого места и сколько осталось (слайдеры на главной)
export function watchInfo(x) {
  const p = x.progress;
  if (!p) return { to: `/anime/${x.alias}`, btn: 'Смотреть', short: 'Смотреть', pct: 0 };
  const hasNext = !!p.nextOrdinal && (!x.episodes_total || p.nextOrdinal <= x.episodes_total || x.is_ongoing);
  const ord = hasNext ? p.nextOrdinal : p.ordinal;
  const started = !hasNext && p.t >= 30; // меньше 30 с — считаем, что серия ещё не начата
  return {
    to: `/watch/${x.alias}/${ord}`,
    btn: started ? `Продолжить ${ord} серию` : `Смотреть ${ord} серию`,
    short: started ? 'Продолжить' : `${ord} серия`,
    ord,
    hasNext,
    pct: hasNext || !p.d ? 0 : Math.min(100, (p.t / p.d) * 100),
    left: hasNext ? '' : `осталось ${fmtTime(p.d - p.t)}`,
    at: started ? `с ${fmtTime(p.t)}` : '',
  };
}
