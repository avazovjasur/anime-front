<script setup>
import { ref, onMounted, onBeforeUnmount, onActivated, onDeactivated } from 'vue';

// Кнопка «наверх» — появляется после пары экранов прокрутки
const show = ref(false);
const onScroll = () => (show.value = window.scrollY > window.innerHeight * 1.5);
const add = () => { onScroll(); window.addEventListener('scroll', onScroll, { passive: true }); };
const remove = () => window.removeEventListener('scroll', onScroll);
const toTop = () => window.scrollTo({ top: 0, behavior: 'smooth' }); // window недоступен в шаблоне
onMounted(add);
onActivated(add);
onDeactivated(remove);
onBeforeUnmount(remove);
</script>

<template>
  <v-fab-transition>
    <v-btn
      v-if="show"
      class="scroll-top"
      icon="mdi-arrow-up"
      color="primary"
      size="large"
      elevation="8"
      aria-label="Наверх"
      @click="toTop"
    />
  </v-fab-transition>
</template>
