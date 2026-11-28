<script setup>
import { useUserStore } from '@/stores/user';

// Кнопки входа через Google и Apple. mode: login — вход/регистрация, link — привязка к текущему аккаунту
const props = defineProps({ mode: { type: String, default: 'login' }, only: String });
const user = useUserStore();
const label = (name) => (props.mode === 'link' ? `Привязать ${name}` : `Продолжить с ${name}`);
</script>

<template>
  <div class="provider-buttons">
    <button
      v-if="!only || only === 'google'"
      type="button"
      class="provider-btn provider-google"
      :disabled="!user.providers.google"
      :title="user.providers.google ? '' : 'Вход через Google ещё не настроен на сервере'"
      @click="user.oauth('google', mode)"
    >
      <!-- официальный логотип Google -->
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
      <span>{{ label('Google') }}</span>
    </button>
    <button
      v-if="!only || only === 'apple'"
      type="button"
      class="provider-btn provider-apple"
      :disabled="!user.providers.apple"
      :title="user.providers.apple ? '' : 'Вход через Apple ещё не настроен на сервере'"
      @click="user.oauth('apple', mode)"
    >
      <v-icon size="22">mdi-apple</v-icon>
      <span>{{ label('Apple') }}</span>
    </button>
    <div v-if="!only && !user.providers.google && !user.providers.apple" class="provider-hint">
      <v-icon size="14">mdi-information-outline</v-icon> Вход через Google и Apple появится, когда администратор добавит ключи
    </div>
  </div>
</template>
