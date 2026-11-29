import { defineStore } from 'pinia';
import { ref, reactive, computed } from 'vue';
import { api } from '@/api';
import { toast } from '@/composables/toast';

export const useUserStore = defineStore('user', () => {
  const settings = reactive({
    adult: false, quality: 720, autoplay: true, autoskip: false, autoskipEnding: false,
    volume: null, muted: false, speed: 1, theater: false,
  });
  const favIds = ref(new Set());
  const loaded = ref(false);
  const gate = ref(null); // { resolve } — открыт диалог 18+

  // ---------- аккаунт ----------
  // последнее известное состояние аккаунта — чтобы шапка сразу рисовалась правильно и не «прыгала» после загрузки
  const HINT = 'yf_account';
  const readHint = () => { try { return JSON.parse(localStorage.getItem(HINT) || 'null'); } catch { return null; } };
  const writeHint = (a) => { try { a ? localStorage.setItem(HINT, JSON.stringify(a)) : localStorage.removeItem(HINT); } catch {} };
  const account = ref(readHint()); // { id, guest, name, avatar, email, methods, stats, createdAt }
  const providers = ref({ google: false, apple: false });
  const authDialog = reactive({ open: false, mode: 'login', reason: '' });
  const authVersion = ref(0); // меняется при входе/выходе — страницы перемонтируются с данными нового аккаунта
  const isGuest = computed(() => !account.value || account.value.guest);

  async function load(force = false) {
    if (loaded.value && !force) return;
    const me = await api.get('/api/me');
    Object.assign(settings, me.settings);
    favIds.value = new Set(me.favorites.filter(Boolean).map((f) => String(f.id)));
    account.value = me.account;
    writeHint(me.account);
    providers.value = me.providers || providers.value;
    loaded.value = true;
    return me;
  }

  async function setSetting(patch) {
    Object.assign(settings, patch);
    await api.post('/api/me/settings', patch);
  }

  const isFav = (id) => favIds.value.has(String(id));

  async function toggleFav(id) {
    const on = !isFav(id);
    const s = new Set(favIds.value);
    on ? s.add(String(id)) : s.delete(String(id));
    favIds.value = s;
    await api.post('/api/me/favorite', { releaseId: id, on });
    api.invalidate('/api/me');
    api.invalidate('/api/home');
    toast(on ? 'Добавлено в избранное' : 'Убрано из избранного', { icon: on ? 'mdi-heart' : 'mdi-heart-off-outline' });
    return on;
  }

  /** Промис: true, если пользователь подтвердил 18+ */
  function requireAdult() {
    if (settings.adult) return Promise.resolve(true);
    return new Promise((resolve) => (gate.value = { resolve }));
  }

  async function answerGate(ok) {
    const g = gate.value;
    gate.value = null;
    if (ok) {
      await setSetting({ adult: true });
      api.invalidate();
    }
    g?.resolve(ok);
  }

  // ---------- вход / регистрация ----------
  function openAuth(mode = 'login', reason = '') {
    Object.assign(authDialog, { open: true, mode, reason });
  }

  async function refreshAfterAuth() {
    api.invalidate();
    loaded.value = false;
    await load(true);
    authVersion.value++;
  }

  async function login(login, password) {
    await api.post('/api/auth/login', { login, password });
    await refreshAfterAuth();
    toast(`С возвращением${account.value?.name ? ', ' + account.value.name : ''}!`, { icon: 'mdi-hand-wave' });
  }

  async function register(payload) {
    const hadHistory = (account.value?.stats?.titles || 0) > 0;
    await api.post('/api/auth/register', payload);
    await refreshAfterAuth();
    toast(hadHistory ? 'Аккаунт создан — история просмотра сохранена' : 'Аккаунт создан', { icon: 'mdi-account-check' });
  }

  async function logout() {
    await api.post('/api/auth/logout', {});
    await refreshAfterAuth();
    toast('Вы вышли из аккаунта', { icon: 'mdi-logout' });
  }

  // OAuth — полноценный переход на страницу провайдера и обратно
  function oauth(provider, mode = 'login') {
    const ret = location.pathname + location.search;
    // origin: с какого адреса открыт сайт (Vercel или свой домен) — туда Google/Apple и вернут после входа
    location.href = `/api/auth/${provider}/start?mode=${mode}&return=${encodeURIComponent(ret)}&origin=${encodeURIComponent(location.origin)}`;
  }

  const setAccount = (a) => { account.value = a; writeHint(a); };
  async function updateProfile(patch) {
    setAccount((await api.post('/api/auth/profile', patch)).account);
  }
  async function setPassword(payload) {
    setAccount((await api.post('/api/auth/password', payload)).account);
  }
  async function unlink(provider) {
    setAccount((await api.post('/api/auth/unlink', { provider })).account);
  }
  async function deleteAccount() {
    await api.post('/api/auth/delete', { confirm: 'УДАЛИТЬ' });
    await refreshAfterAuth();
  }

  return {
    settings, favIds, loaded, gate, load, setSetting, isFav, toggleFav, requireAdult, answerGate,
    account, providers, authDialog, authVersion, isGuest, openAuth, login, register, logout, oauth,
    updateProfile, setPassword, unlink, deleteAccount, refreshAfterAuth,
  };
});
