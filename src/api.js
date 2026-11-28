const cache = new Map();

async function req(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // message — человекочитаемый текст от сервера, code — машинный код ошибки
    const e = new Error(data.message || data.error || res.statusText);
    e.status = res.status;
    e.code = data.error;
    throw e;
  }
  return data;
}

export const api = {
  /** GET с опциональным кэшем на ttl секунд */
  get(url, { ttl = 0 } = {}) {
    const hit = cache.get(url);
    if (ttl && hit && hit.exp > Date.now()) return hit.p;
    const p = req('GET', url).catch((e) => {
      cache.delete(url);
      throw e;
    });
    if (ttl) cache.set(url, { p, exp: Date.now() + ttl * 1000 });
    return p;
  },
  post: (url, body) => req('POST', url, body),
  invalidate(prefix = '') {
    for (const k of cache.keys()) if (k.startsWith(prefix)) cache.delete(k);
  },
  /** Надёжная отправка при закрытии вкладки */
  beacon(url, body) {
    try {
      return navigator.sendBeacon(url, new Blob([JSON.stringify(body)], { type: 'application/json' }));
    } catch {
      return false;
    }
  },
};
