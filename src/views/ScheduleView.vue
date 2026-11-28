<script setup>
import { ref, computed, onMounted } from 'vue';
import { api } from '@/api';
import { plural } from '@/utils';
import AnimeCard from '@/components/AnimeCard.vue';
import ErrorState from '@/components/ErrorState.vue';

const items = ref(null);
const error = ref('');
const names = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const short = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const today = ((new Date().getDay() + 6) % 7) + 1;
const order = [...Array(7)].map((_, i) => ((today - 1 + i) % 7) + 1); // начинаем с сегодня
const day = ref(today);

async function load() {
  error.value = '';
  try {
    items.value = (await api.get('/api/schedule', { ttl: 600 })).items;
  } catch (e) {
    error.value = e.message;
  }
}
onMounted(load);

const byDay = computed(() => Object.fromEntries(order.map((d) => [d, (items.value || []).filter((x) => x.day === d)])));
const label = (d) => (d === today ? 'Сегодня' : d === (today % 7) + 1 ? 'Завтра' : names[d - 1]);
const note = (x) => (x.next_episode ? `Ждём ${x.next_episode} серию` : x.last_episode ? `Вышла ${x.last_episode} серия` : '');
const list = computed(() => byDay.value[day.value] || []);
</script>

<template>
  <div class="page">
    <div class="d-flex align-end flex-wrap ga-2 mb-2">
      <h1 class="page-title mb-0">Расписание</h1>
      <v-spacer />
      <span v-if="items" class="muted mb-1">{{ items.length }} {{ plural(items.length, 'онгоинг', 'онгоинга', 'онгоингов') }} на этой неделе</span>
    </div>

    <ErrorState v-if="error" :message="error" @retry="load" />

    <template v-else>
      <v-tabs v-model="day" show-arrows class="mb-6 mt-4">
        <v-tab v-for="d in order" :key="d" :value="d">
          <span class="d-none d-sm-inline">{{ label(d) }}</span>
          <span class="d-sm-none">{{ d === today ? 'Сегодня' : short[d - 1] }}</span>
          <v-chip size="small" variant="tonal" :color="d === day ? 'primary' : undefined" class="ml-2" style="min-width: 30px; justify-content: center">
            {{ items ? byDay[d].length : '·' }}
          </v-chip>
        </v-tab>
      </v-tabs>

      <div v-if="!items" class="grid">
        <div v-for="i in 12" :key="i"><div class="sk sk-poster" /><div class="sk sk-line" /><div class="sk sk-line short" /></div>
      </div>
      <v-empty-state v-else-if="!list.length" icon="mdi-calendar-blank-outline" headline="В этот день ничего не выходит" />
      <div v-else class="grid">
        <AnimeCard v-for="x in list" :key="x.id" :item="x" :note="note(x)" />
      </div>
    </template>
  </div>
</template>
