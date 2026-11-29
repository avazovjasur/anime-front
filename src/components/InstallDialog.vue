<script setup>
import BrandMark from './BrandMark.vue';
import { isIOS, isStandalone, installOpen, canPrompt, promptInstall } from '@/composables/install';

async function install() {
  if (await promptInstall()) installOpen.value = false;
}
</script>

<template>
  <v-dialog v-model="installOpen" max-width="440">
    <v-card color="surface" class="install-card pa-6" border>
      <v-btn icon="mdi-close" variant="text" class="auth-close" aria-label="Закрыть" @click="installOpen = false" />
      <div class="d-flex flex-column align-center text-center">
        <BrandMark :size="64" class="logo-mark mb-4" />
        <div class="text-h6 font-weight-bold">YumeFlix как приложение</div>
        <div class="muted mt-1">
          Открывается с экрана «Домой» без панелей браузера — видео на весь экран, можно смотреть горизонтально, не включая автоповорот.
        </div>
      </div>

      <div v-if="isStandalone()" class="install-done mt-5"><v-icon color="success">mdi-check-circle</v-icon>Приложение уже установлено — вы в нём</div>

      <!-- iPhone / iPad: только вручную через «Поделиться» -->
      <ol v-else-if="isIOS" class="install-steps mt-5">
        <li><span class="install-n">1</span><span>Нажмите <b>«Поделиться»</b> <v-icon size="20" class="install-ico">mdi-export-variant</v-icon> в панели браузера<small>В Brave и Chrome она может быть в меню «•••»</small></span></li>
        <li><span class="install-n">2</span><span>Выберите <b>«На экран „Домой“»</b> <v-icon size="20" class="install-ico">mdi-plus-box-outline</v-icon></span></li>
        <li><span class="install-n">3</span><span>Нажмите <b>«Добавить»</b> и открывайте YumeFlix с экрана «Домой»</span></li>
      </ol>

      <!-- Android / Chrome: системная установка -->
      <div v-else-if="canPrompt" class="mt-5">
        <v-btn color="primary" size="large" block prepend-icon="mdi-download" @click="install">Установить</v-btn>
      </div>
      <ol v-else class="install-steps mt-5">
        <li><span class="install-n">1</span><span>Откройте меню браузера <v-icon size="20" class="install-ico">mdi-dots-vertical</v-icon></span></li>
        <li><span class="install-n">2</span><span>Выберите <b>«Установить приложение»</b> или <b>«Добавить на главный экран»</b></span></li>
      </ol>

      <v-btn variant="tonal" block class="mt-5" @click="installOpen = false">Понятно</v-btn>
    </v-card>
  </v-dialog>
</template>
