<script setup>
import { ref, computed, watch } from 'vue';
import { useDisplay } from 'vuetify';
import { useUserStore } from '@/stores/user';
import { plural } from '@/utils';
import ProviderButtons from './ProviderButtons.vue';
import BrandMark from './BrandMark.vue';

const user = useUserStore();
const { xs } = useDisplay();

const form = ref({ name: '', login: '', password: '' });
const show = ref(false);
const busy = ref(false);
const error = ref('');

const isReg = computed(() => user.authDialog.mode === 'register');
const titles = computed(() => user.account?.stats?.titles || 0);
const open = computed({
  get: () => user.authDialog.open,
  set: (v) => (user.authDialog.open = v),
});
watch(open, (v) => { if (v) { error.value = ''; form.value.password = ''; } });
watch(() => user.authDialog.mode, () => (error.value = ''));

// подсказка о надёжности пароля
const strength = computed(() => {
  const p = form.value.password;
  if (!p) return null;
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[A-ZА-Я]/.test(p) && /[a-zа-я]/.test(p)) s++;
  if (/\d/.test(p) && /[^\w\s]/.test(p)) s++;
  return [
    { v: 15, c: 'error', t: 'Слишком короткий' },
    { v: 40, c: 'warning', t: 'Слабый' },
    { v: 65, c: 'warning', t: 'Нормальный' },
    { v: 85, c: 'success', t: 'Хороший' },
    { v: 100, c: 'success', t: 'Отличный' },
  ][p.length < 8 ? 0 : s];
});

async function submit() {
  error.value = '';
  const { name, login, password } = form.value;
  if (!login.trim() || !password) return (error.value = 'Введите логин и пароль');
  if (isReg.value && password.length < 8) return (error.value = 'Пароль должен быть не короче 8 символов');
  busy.value = true;
  try {
    if (isReg.value) await user.register({ name, login, password });
    else await user.login(login, password);
    open.value = false;
    form.value = { name: '', login: '', password: '' };
  } catch (e) {
    error.value = e.message;
  } finally {
    busy.value = false;
  }
}
const switchMode = () => (user.authDialog.mode = isReg.value ? 'login' : 'register');
</script>

<template>
  <v-dialog v-model="open" max-width="460" :fullscreen="xs" scrollable>
    <v-card class="auth-card" color="surface">
      <v-btn class="auth-close" icon="mdi-close" variant="text" aria-label="Закрыть" @click="open = false" />
      <v-card-text class="pa-7">
        <div class="text-center mb-6">
          <BrandMark :size="60" class="logo-mark mx-auto mb-4" />
          <div class="text-h5 font-weight-bold">{{ isReg ? 'Создать аккаунт' : 'Вход в YumeFlix' }}</div>
          <div class="muted mt-1">{{ user.authDialog.reason || 'Сохраняйте историю и продолжайте с любого устройства' }}</div>
        </div>

        <v-alert v-if="titles" type="success" variant="tonal" density="compact" class="mb-5" icon="mdi-history">
          Ваша история ({{ titles }} {{ plural(titles, 'тайтл', 'тайтла', 'тайтлов') }}) и избранное перенесутся в аккаунт
        </v-alert>

        <ProviderButtons />

        <div class="auth-divider"><span>или {{ isReg ? 'с логином и паролем' : 'по логину' }}</span></div>

        <v-form @submit.prevent="submit">
          <v-text-field
            v-if="isReg"
            v-model="form.name"
            placeholder="Имя (необязательно)"
            prepend-inner-icon="mdi-account-outline"
            autocomplete="nickname"
            class="mb-3"
            hide-details
          />
          <v-text-field
            v-model="form.login"
            placeholder="Логин или e-mail"
            prepend-inner-icon="mdi-at"
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
            class="mb-3"
            hide-details
          />
          <v-text-field
            v-model="form.password"
            placeholder="Пароль"
            prepend-inner-icon="mdi-lock-outline"
            :type="show ? 'text' : 'password'"
            :append-inner-icon="show ? 'mdi-eye-off-outline' : 'mdi-eye-outline'"
            :autocomplete="isReg ? 'new-password' : 'current-password'"
            hide-details
            @click:append-inner="show = !show"
          />
          <div v-if="isReg && strength" class="d-flex align-center ga-3 mt-2">
            <v-progress-linear :model-value="strength.v" :color="strength.c" height="4" rounded />
            <span class="text-caption text-no-wrap" :class="`text-${strength.c}`">{{ strength.t }}</span>
          </div>

          <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-4" :text="error" />

          <v-btn type="submit" color="primary" size="x-large" block class="mt-5" :loading="busy">
            {{ isReg ? 'Зарегистрироваться' : 'Войти' }}
          </v-btn>
        </v-form>

        <div class="text-center mt-5 muted">
          {{ isReg ? 'Уже есть аккаунт?' : 'Нет аккаунта?' }}
          <button class="auth-switch" type="button" @click="switchMode">{{ isReg ? 'Войти' : 'Зарегистрироваться' }}</button>
        </div>
        <div v-if="isReg" class="text-center text-caption muted mt-3">
          После регистрации в профиле можно привязать ещё Google и Apple — тогда войти получится любым способом.
        </div>
      </v-card-text>
    </v-card>
  </v-dialog>
</template>
