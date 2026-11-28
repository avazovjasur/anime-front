<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from '@/api';
import { useUserStore } from '@/stores/user';
import { toast } from '@/composables/toast';
import { ago } from '@/utils';

// Вкладка «Аккаунт»: способы входа (привязка/отвязка), пароль, имя, устройства, удаление
const user = useUserStore();
const acc = computed(() => user.account);
const m = computed(() => acc.value?.methods || {});
const count = computed(() => Object.values(m.value).filter(Boolean).length);

const METHODS = [
  { key: 'password', title: 'Логин и пароль', icon: 'mdi-form-textbox-password' },
  { key: 'google', title: 'Google', icon: 'google' },
  { key: 'apple', title: 'Apple ID', icon: 'mdi-apple' },
];
const detail = (k) => (k === 'password' ? m.value.password?.login : m.value[k]?.email || 'привязан');
const date = (ts) => (ts ? new Date(ts).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' }) : '');

// ---------- имя ----------
const name = ref(acc.value?.name || '');
const savingName = ref(false);
async function saveName() {
  savingName.value = true;
  try {
    await user.updateProfile({ name: name.value });
    toast('Имя сохранено', { icon: 'mdi-check' });
  } catch (e) { toast(e.message, { icon: 'mdi-alert-circle-outline' }); }
  finally { savingName.value = false; }
}

// ---------- пароль ----------
const pw = ref({ open: false, login: '', current: '', password: '', show: false, busy: false, error: '' });
async function savePassword() {
  pw.value.error = '';
  pw.value.busy = true;
  try {
    await user.setPassword(m.value.password ? { current: pw.value.current, password: pw.value.password } : { login: pw.value.login, password: pw.value.password });
    toast(m.value.password && pw.value.current ? 'Пароль изменён. На других устройствах нужно войти заново' : 'Пароль установлен — теперь можно входить по логину', { icon: 'mdi-lock-check', timeout: 5000 });
    pw.value = { open: false, login: '', current: '', password: '', show: false, busy: false, error: '' };
    loadSessions();
  } catch (e) { pw.value.error = e.message; }
  finally { pw.value.busy = false; }
}

// ---------- отвязка ----------
const unlinking = ref(null);
async function unlink(k) {
  unlinking.value = k;
  try {
    await user.unlink(k);
    toast(`${METHODS.find((x) => x.key === k).title} отвязан`, { icon: 'mdi-link-variant-off' });
  } catch (e) { toast(e.message, { icon: 'mdi-alert-circle-outline', timeout: 5000 }); }
  finally { unlinking.value = null; }
}

// ---------- устройства ----------
const sessions = ref([]);
async function loadSessions() {
  try { sessions.value = (await api.get('/api/auth/sessions')).sessions; } catch {}
}
function device(ua = '') {
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Устройство';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /YaBrowser/.test(ua) ? 'Яндекс Браузер' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'браузер';
  const icon = /Android|iPhone/.test(ua) ? 'mdi-cellphone' : /iPad/.test(ua) ? 'mdi-tablet' : 'mdi-monitor';
  return { title: `${br} · ${os}`, icon };
}
async function revoke(id) {
  await api.post('/api/auth/sessions/revoke', id ? { id } : { all: true });
  toast(id ? 'Сеанс завершён' : 'Выполнен выход на всех других устройствах', { icon: 'mdi-check' });
  loadSessions();
}

// ---------- удаление ----------
const del = ref({ open: false, text: '', busy: false });
async function deleteAccount() {
  del.value.busy = true;
  try {
    await user.deleteAccount();
    toast('Аккаунт удалён', { icon: 'mdi-delete' });
  } finally { del.value = { open: false, text: '', busy: false }; }
}

onMounted(loadSessions);
</script>

<template>
  <div class="acc">
    <!-- надёжность -->
    <div class="acc-safety" :class="`lvl-${count}`">
      <v-icon size="30">{{ count >= 2 ? 'mdi-shield-check' : 'mdi-shield-alert-outline' }}</v-icon>
      <div class="flex-grow-1">
        <div class="font-weight-bold">
          {{ count >= 3 ? 'Аккаунт надёжно защищён от потери' : count === 2 ? 'Хорошо: два способа входа' : 'Привяжите второй способ входа' }}
        </div>
        <div class="text-body-2 acc-safety-sub">
          {{ count >= 2 ? 'Если один способ станет недоступен, вы войдёте другим — история и избранное останутся с вами.' : 'Сейчас войти можно только одним способом. Если доступ к нему пропадёт, аккаунт будет не восстановить.' }}
        </div>
      </div>
      <div class="acc-dots"><i v-for="i in 3" :key="i" :class="{ on: i <= count }" /></div>
    </div>

    <!-- способы входа -->
    <h3 class="section-title mt-8">Способы входа</h3>
    <div class="acc-list">
      <div v-for="x in METHODS" :key="x.key" class="acc-row">
        <div class="acc-ico" :class="`ico-${x.key}`">
          <svg v-if="x.icon === 'google'" width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          <v-icon v-else size="22">{{ x.icon }}</v-icon>
        </div>
        <div class="flex-grow-1" style="min-width: 0">
          <div class="font-weight-bold">{{ x.title }}</div>
          <div v-if="m[x.key]" class="text-body-2 muted ellipsis">
            <v-icon size="14" color="success">mdi-check-circle</v-icon> {{ detail(x.key) }}<template v-if="m[x.key].at"> · с {{ date(m[x.key].at) }}</template>
          </div>
          <div v-else class="text-body-2 muted">Не привязан</div>
        </div>

        <template v-if="m[x.key]">
          <v-btn v-if="x.key === 'password'" variant="tonal" @click="pw.open = !pw.open">Сменить пароль</v-btn>
          <v-btn
            variant="text"
            color="error"
            :disabled="count <= 1"
            :loading="unlinking === x.key"
            :title="count <= 1 ? 'Это единственный способ входа' : ''"
            @click="unlink(x.key)"
          >
            Отвязать
          </v-btn>
        </template>
        <template v-else>
          <v-btn v-if="x.key === 'password'" color="primary" variant="tonal" @click="pw.open = !pw.open">Задать пароль</v-btn>
          <v-btn
            v-else
            color="primary"
            variant="tonal"
            :disabled="!user.providers[x.key]"
            :title="user.providers[x.key] ? '' : 'Не настроено на сервере'"
            @click="user.oauth(x.key, 'link')"
          >
            Привязать
          </v-btn>
        </template>
      </div>

      <!-- форма пароля -->
      <v-expand-transition>
        <v-form v-if="pw.open" class="acc-pw" @submit.prevent="savePassword">
          <v-text-field v-if="!m.password" v-model="pw.login" placeholder="Логин или e-mail" prepend-inner-icon="mdi-at" autocomplete="username" hide-details />
          <v-text-field v-else v-model="pw.current" placeholder="Текущий пароль" prepend-inner-icon="mdi-lock-outline" type="password" autocomplete="current-password" hide-details />
          <v-text-field
            v-model="pw.password"
            placeholder="Новый пароль (от 8 символов)"
            prepend-inner-icon="mdi-lock-plus-outline"
            :type="pw.show ? 'text' : 'password'"
            :append-inner-icon="pw.show ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
            autocomplete="new-password"
            hide-details
            @click:append-inner="pw.show = !pw.show"
          />
          <v-alert v-if="pw.error" type="error" variant="tonal" density="compact" :text="pw.error" />
          <div class="d-flex ga-2">
            <v-btn type="submit" color="primary" :loading="pw.busy">Сохранить</v-btn>
            <v-btn variant="text" @click="pw.open = false">Отмена</v-btn>
          </div>
        </v-form>
      </v-expand-transition>
    </div>

    <!-- профиль -->
    <h3 class="section-title mt-8">Профиль</h3>
    <div class="acc-list">
      <div class="acc-row">
        <v-text-field v-model="name" placeholder="Имя" prepend-inner-icon="mdi-account-outline" hide-details maxlength="40" class="flex-grow-1" @keydown.enter="saveName" />
        <v-btn color="primary" variant="tonal" height="48" :loading="savingName" :disabled="name === acc.name" @click="saveName">Сохранить</v-btn>
      </div>
      <div class="acc-row muted text-body-2">
        <v-icon size="18">mdi-calendar-account-outline</v-icon> С нами с {{ date(acc.createdAt) }}
      </div>
    </div>

    <!-- устройства -->
    <div class="d-flex align-center mt-8 mb-3">
      <h3 class="section-title mb-0">Устройства</h3>
      <v-spacer />
      <v-btn v-if="sessions.length > 1" variant="text" size="small" prepend-icon="mdi-logout-variant" @click="revoke()">Выйти на остальных</v-btn>
    </div>
    <div class="acc-list">
      <div v-for="s in sessions" :key="s.id" class="acc-row">
        <div class="acc-ico"><v-icon>{{ device(s.ua).icon }}</v-icon></div>
        <div class="flex-grow-1" style="min-width: 0">
          <div class="font-weight-bold">
            {{ device(s.ua).title }}
            <v-chip v-if="s.current" size="small" color="success" variant="tonal" class="ml-2">это устройство</v-chip>
          </div>
          <div class="text-body-2 muted">активность {{ ago(s.seenAt) }} · вход {{ date(s.createdAt) }}</div>
        </div>
        <v-btn v-if="!s.current" variant="text" color="error" @click="revoke(s.id)">Завершить</v-btn>
      </div>
    </div>

    <!-- выход и удаление -->
    <h3 class="section-title mt-8">Выход и удаление</h3>
    <div class="acc-list">
      <div class="acc-row">
        <div class="flex-grow-1">
          <div class="font-weight-bold">Выйти из аккаунта</div>
          <div class="text-body-2 muted">История останется в аккаунте — войдите снова любым способом</div>
        </div>
        <v-btn variant="tonal" prepend-icon="mdi-logout" @click="user.logout()">Выйти</v-btn>
      </div>
      <div class="acc-row">
        <div class="flex-grow-1">
          <div class="font-weight-bold text-error">Удалить аккаунт</div>
          <div class="text-body-2 muted">История, избранное и настройки будут удалены без возможности восстановления</div>
        </div>
        <v-btn variant="text" color="error" prepend-icon="mdi-delete-outline" @click="del.open = true">Удалить</v-btn>
      </div>
    </div>

    <v-dialog v-model="del.open" max-width="440">
      <v-card class="pa-6" color="surface">
        <div class="text-h6 font-weight-bold mb-2">Удалить аккаунт навсегда?</div>
        <div class="muted mb-4">Вся история просмотров, избранное и настройки будут удалены. Чтобы подтвердить, введите <b>УДАЛИТЬ</b>.</div>
        <v-text-field v-model="del.text" placeholder="УДАЛИТЬ" hide-details autofocus />
        <div class="d-flex ga-2 justify-end mt-5">
          <v-btn variant="text" @click="del.open = false">Отмена</v-btn>
          <v-btn color="error" :disabled="del.text !== 'УДАЛИТЬ'" :loading="del.busy" @click="deleteAccount">Удалить навсегда</v-btn>
        </div>
      </v-card>
    </v-dialog>
  </div>
</template>
