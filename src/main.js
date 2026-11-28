import { createApp } from 'vue';
import { createPinia } from 'pinia';
import 'vuetify/styles';
import '@mdi/font/css/materialdesignicons.css';
import './assets/main.css';
import './assets/pages.css';

import App from './App.vue';
import router from './router';
import vuetify from './plugins/vuetify';

const app = createApp(App).use(createPinia()).use(router).use(vuetify);

// Монтируем после загрузки шрифта: иначе при первом заходе текст перерисовывается
// другим шрифтом и шапка/кнопки «прыгают». Не ждём дольше 1.5 с на медленной сети.
const fontsReady = document.fonts
  ? Promise.race([
      Promise.all(['400 1em Manrope', '700 1em Manrope', '800 1em Manrope'].map((f) => document.fonts.load(f, 'АаЯяAa0'))),
      new Promise((r) => setTimeout(r, 1500)),
    ]).catch(() => {})
  : Promise.resolve();

fontsReady.finally(() => app.mount('#app'));
