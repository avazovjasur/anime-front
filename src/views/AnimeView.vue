<script setup>
import PosterImg from '@/components/PosterImg.vue';
import { ref, computed, watch, nextTick } from 'vue';
import { keepTabsInView } from '@/composables/tabs';
import { useRoute, useRouter } from 'vue-router';
import { api } from '@/api';
import { useUserStore } from '@/stores/user';
import { fmtTime, scoreColor, plural } from '@/utils';
import { toast } from '@/composables/toast';
import AnimeCard from '@/components/AnimeCard.vue';
import EpisodeBrowser from '@/components/EpisodeBrowser.vue';
import ErrorState from '@/components/ErrorState.vue';

const route = useRoute();
const router = useRouter();
const user = useUserStore();
const r = ref(null);
const error = ref('');
const expanded = ref(false);
const reaction = ref(0);

// вкладки переключаются без прыжков страницы (см. composables/tabs.js)
const tabsAnchor = ref(null);
watch(() => route.query.tab, () => nextTick(() => keepTabsInView(tabsAnchor.value)));

const tab = computed({
  get: () => route.query.tab || (r.value && !r.value.episodes.length ? 'about' : 'episodes'),
  set: (t) => router.replace({ query: { ...route.query, tab: t } }),
});

async function load() {
  r.value = null;
  error.value = '';
  expanded.value = false;
  try {
    r.value = await api.get('/api/release/' + route.params.alias);
    reaction.value = r.value.user.reaction;
    document.title = r.value.title + ' · YumeFlix';
  } catch (e) {
    error.value = e.message;
  }
}
watch(() => route.params.alias, (a, old) => {
  if (!a) return;
  if (old && a !== old && route.query.tab) router.replace({ query: {} }); // новое аниме — с вкладки «Серии»
  load();
}, { immediate: true });

// главная кнопка: продолжить / следующая серия / начать
const cta = computed(() => {
  const rel = r.value;
  if (!rel?.episodes.length) return null;
  const last = rel.user.last;
  const lastEp = last && rel.episodes.find((e) => e.id === last.epId);
  const done = last?.d && last.t / last.d > 0.92;
  if (lastEp && done) {
    const nxt = rel.episodes[rel.episodes.indexOf(lastEp) + 1];
    if (nxt) return { to: `/watch/${rel.alias}/${nxt.ordinal}`, label: `Смотреть ${nxt.ordinal} серию`, icon: 'mdi-skip-next' };
  }
  if (lastEp && !done) {
    const started = last.t >= 30; // меньше 30 с — серия по сути не начата
    return {
      to: `/watch/${rel.alias}/${lastEp.ordinal}`,
      label: started ? `Продолжить ${lastEp.ordinal} серию` : `Смотреть ${lastEp.ordinal} серию`,
      sub: started ? `с ${fmtTime(last.t)}` : '',
      icon: 'mdi-play',
    };
  }
  return { to: `/watch/${rel.alias}/${rel.episodes[0].ordinal}`, label: lastEp ? 'Пересмотреть с 1 серии' : 'Смотреть с 1 серии', icon: 'mdi-play' };
});

const watchedCount = computed(() => Object.values(r.value?.user.episodes || {}).filter((e) => e.d && e.t / e.d > 0.8).length);
const watchedPct = computed(() => (r.value?.episodes.length ? Math.round((watchedCount.value / r.value.episodes.length) * 100) : 0));
const franchise = computed(() => r.value?.franchise || []);

const DAY = { Понедельник: 'понедельникам', Вторник: 'вторникам', Среда: 'средам', Четверг: 'четвергам', Пятница: 'пятницам', Суббота: 'субботам', Воскресенье: 'воскресеньям' };
const facts = computed(() => {
  const x = r.value;
  if (!x) return [];
  return [
    x.year && `${x.year}${x.season ? ' · ' + x.season : ''}`,
    x.type,
    x.episodes_total ? `${x.episodes.length} из ${x.episodes_total} эп.` : `${x.episodes.length} эп.`,
    x.duration && `~${x.duration} мин`,
    x.age,
  ].filter(Boolean);
});
const info = computed(() => {
  const x = r.value;
  if (!x) return [];
  return [
    ['Тип', x.type],
    ['Год', x.year],
    ['Сезон', x.season],
    ['Эпизоды', x.episodes_total ? `${x.episodes.length} из ${x.episodes_total}` : x.episodes.length],
    ['Длительность', x.duration && `~${x.duration} мин`],
    ['Статус', x.is_ongoing ? 'Выходит' : 'Завершён'],
    ['Выход серий', x.is_ongoing && x.publish_day ? `по ${DAY[x.publish_day] || x.publish_day}` : null],
    ['Озвучка', x.in_production ? 'В процессе' : 'Завершена'],
    ['Возраст', x.age],
    ['Обновлено', x.updated_at && new Date(x.updated_at).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' })],
  ].filter(([, v]) => v);
});

async function react(v) {
  reaction.value = reaction.value === v ? 0 : v;
  await api.post('/api/me/reaction', { releaseId: r.value.id, value: reaction.value });
  api.invalidate('/api/home');
  if (reaction.value) toast(reaction.value > 0 ? 'Учтём — будем советовать похожее' : 'Учтём — будем советовать меньше такого', { icon: reaction.value > 0 ? 'mdi-thumb-up' : 'mdi-thumb-down' });
}

async function share() {
  const url = location.origin + `/anime/${r.value.alias}`;
  try {
    if (navigator.share) await navigator.share({ title: r.value.title, url });
    else {
      await navigator.clipboard.writeText(url);
      toast('Ссылка скопирована', { icon: 'mdi-link-variant' });
    }
  } catch {}
}

function openAbout() {
  tab.value = 'about';
  requestAnimationFrame(() => document.querySelector('.ah-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}
</script>

<template>
  <ErrorState v-if="error" :message="error" @retry="load" />

  <section v-else-if="!r" class="ah">
    <div class="ah-inner">
      <div class="sk sk-poster ah-poster" />
      <div class="ah-info">
        <div class="sk" style="width: 200px; height: 16px" />
        <div class="sk" style="width: 70%; height: 48px; margin-top: 16px" />
        <div class="sk sk-line" style="width: 40%" />
        <div class="sk" style="width: 60%; height: 22px; margin-top: 20px" />
        <div class="sk sk-line" style="width: 100%" /><div class="sk sk-line" style="width: 90%" />
        <div class="sk" style="width: 320px; height: 52px; margin-top: 24px" />
      </div>
    </div>
  </section>

  <template v-else>
    <!-- ===== hero ===== -->
    <section class="ah">
      <div class="ah-bg" :style="{ backgroundImage: `url('${r.background || r.poster}')` }" />
      <div class="ah-inner">
        <PosterImg class="ah-poster" :src="r.poster" :thumb="r.poster_thumb" :ratio="0.7" :alt="r.title" eager />

        <div class="ah-info">
          <nav class="ah-crumbs" aria-label="Навигация">
            <router-link to="/catalog">Каталог</router-link>
            <v-icon size="14">mdi-chevron-right</v-icon>
            <router-link v-if="r.type_value" :to="{ path: '/catalog', query: { types: r.type_value } }">{{ r.type }}</router-link>
            <template v-if="r.year">
              <v-icon size="14">mdi-chevron-right</v-icon>
              <router-link :to="{ path: '/catalog', query: { from: r.year, to: r.year } }">{{ r.year }}</router-link>
            </template>
          </nav>

          <h1 class="ah-title">{{ r.title }}</h1>
          <div v-if="r.title_en" class="ah-alt">{{ r.title_en }}</div>

          <div class="ah-facts">
            <span v-if="r.shiki" class="ah-score" title="Рейтинг Shikimori">
              <v-icon :color="scoreColor(r.shiki)" size="20">mdi-star</v-icon><b>{{ r.shiki.toFixed(1) }}</b>
              <small>Shikimori</small>
            </span>
            <span v-if="r.mal" class="ah-score" title="Рейтинг MyAnimeList">
              <v-icon :color="scoreColor(r.mal)" size="20">mdi-star</v-icon><b>{{ r.mal.toFixed(1) }}</b>
              <small>MAL</small>
            </span>
            <span v-for="x in facts" :key="x" class="ah-fact">{{ x }}</span>
          </div>

          <div v-if="r.is_ongoing" class="ah-status">
            <span class="live-dot" />
            Выходит<template v-if="r.publish_day"> · новые серии по {{ DAY[r.publish_day] || r.publish_day }}</template>
          </div>

          <div class="ah-genres">
            <v-chip v-for="g in r.genres" :key="g.id" :to="{ path: '/catalog', query: { genres: g.id } }" variant="outlined">{{ g.name }}</v-chip>
          </div>

          <p class="ah-desc clamp-3">{{ r.description }}</p>
          <button v-if="r.description?.length > 220" class="ah-more" @click="openAbout">Подробнее о тайтле <v-icon size="16">mdi-chevron-right</v-icon></button>

          <div v-if="watchedCount" class="ah-progress">
            <div class="d-flex justify-space-between mb-2">
              <span><v-icon size="16" color="success" class="mr-1">mdi-check-circle</v-icon>Просмотрено {{ watchedCount }} из {{ r.episodes.length }}</span>
              <span class="muted">{{ watchedPct }}%</span>
            </div>
            <v-progress-linear :model-value="watchedPct" color="success" bg-color="white" bg-opacity="0.12" height="6" rounded />
          </div>

          <div class="ah-actions">
            <v-btn v-if="cta" color="primary" size="x-large" :prepend-icon="cta.icon" :to="cta.to" class="px-7">
              {{ cta.label }}<span v-if="cta.sub" class="ml-2 font-weight-medium" style="opacity: 0.8">{{ cta.sub }}</span>
            </v-btn>
            <v-btn v-else size="x-large" disabled prepend-icon="mdi-timer-sand">Серий пока нет</v-btn>
            <v-btn
              size="x-large"
              class="ah-fav"
              :variant="user.isFav(r.id) ? 'flat' : 'tonal'"
              :color="user.isFav(r.id) ? 'primary' : undefined"
              :prepend-icon="user.isFav(r.id) ? 'mdi-heart' : 'mdi-heart-outline'"
              :aria-label="user.isFav(r.id) ? 'Убрать из избранного' : 'В избранное'"
              @click="user.toggleFav(r.id)"
            >
              <span class="ah-fav-label">{{ user.isFav(r.id) ? 'В избранном' : 'В избранное' }}</span>
            </v-btn>
            <div class="ah-icons">
              <v-btn size="x-large" variant="tonal" class="square-btn" :color="reaction > 0 ? 'success' : undefined" aria-label="Нравится" @click="react(1)">
                <v-icon size="24">{{ reaction > 0 ? 'mdi-thumb-up' : 'mdi-thumb-up-outline' }}</v-icon>
                <v-tooltip activator="parent" text="Нравится — советовать похожее" />
              </v-btn>
              <v-btn size="x-large" variant="tonal" class="square-btn" :color="reaction < 0 ? 'error' : undefined" aria-label="Не нравится" @click="react(-1)">
                <v-icon size="24">{{ reaction < 0 ? 'mdi-thumb-down' : 'mdi-thumb-down-outline' }}</v-icon>
                <v-tooltip activator="parent" text="Не нравится — советовать меньше такого" />
              </v-btn>
              <v-btn size="x-large" variant="tonal" class="square-btn" aria-label="Поделиться" @click="share">
                <v-icon size="22">mdi-share-variant-outline</v-icon>
                <v-tooltip activator="parent" text="Поделиться" />
              </v-btn>
            </div>
          </div>

          <v-alert v-if="r.notification" type="info" variant="tonal" density="compact" class="mt-5" :text="r.notification" />
          <v-alert v-if="r.blocked" type="warning" variant="tonal" density="compact" class="mt-5" text="Релиз может быть недоступен в вашем регионе." />
        </div>
      </div>
    </section>

    <!-- ===== вкладки ===== -->
    <div class="page pt-0">
      <div ref="tabsAnchor" />
      <v-tabs v-model="tab" class="ah-tabs tabs-sticky" show-arrows>
        <v-tab v-if="r.episodes.length" value="episodes" prepend-icon="mdi-play-box-multiple-outline">
          Серии <span class="tab-count">{{ r.episodes.length }}</span>
        </v-tab>
        <v-tab value="about" prepend-icon="mdi-information-outline">О тайтле</v-tab>
        <v-tab v-if="franchise.length > 1" value="franchise" prepend-icon="mdi-family-tree">
          Франшиза <span class="tab-count">{{ franchise.length }}</span>
        </v-tab>
        <v-tab v-if="r.similar?.length" value="similar" prepend-icon="mdi-auto-fix">Похожие</v-tab>
      </v-tabs>

      <!-- серии -->
      <div class="tab-body">
      <div v-if="tab === 'episodes' && r.episodes.length" class="tab-pane">
        <EpisodeBrowser :alias="r.alias" :episodes="r.episodes" :progress="r.user.episodes" :current-id="r.user.last?.epId" />
      </div>

      <!-- о тайтле -->
      <div v-else-if="tab === 'about'" class="tab-pane about">
        <div>
          <h3 class="section-title">Описание</h3>
          <p class="desc">{{ r.description || 'Описание пока не добавлено.' }}</p>

          <template v-if="r.team?.length">
            <h3 class="section-title mt-8">Над релизом работали</h3>
            <div class="team">
              <div v-for="t in r.team" :key="t.role" class="team-row">
                <div class="team-role">{{ t.role }}</div>
                <div class="d-flex flex-wrap ga-2">
                  <v-chip v-for="n in t.names" :key="n" size="small" variant="tonal" prepend-icon="mdi-account-voice">{{ n }}</v-chip>
                </div>
              </div>
            </div>
          </template>
        </div>

        <aside class="about-side">
          <div class="info-card">
            <div v-for="[k, v] in info" :key="k" class="info-row">
              <span class="muted">{{ k }}</span><span class="font-weight-bold text-right">{{ v }}</span>
            </div>
          </div>
          <div class="info-card mt-4">
            <div class="rating-row" v-if="r.shiki">
              <span>Shikimori</span>
              <v-progress-linear :model-value="r.shiki * 10" :color="scoreColor(r.shiki)" height="6" rounded bg-color="white" bg-opacity="0.1" />
              <b>{{ r.shiki.toFixed(1) }}</b>
            </div>
            <div class="rating-row" v-if="r.mal">
              <span>MyAnimeList</span>
              <v-progress-linear :model-value="r.mal * 10" :color="scoreColor(r.mal)" height="6" rounded bg-color="white" bg-opacity="0.1" />
              <b>{{ r.mal.toFixed(1) }}</b>
            </div>
            <div class="muted text-caption mt-2" v-if="r.shiki_votes || r.favorites">
              <template v-if="r.shiki_votes">{{ r.shiki_votes.toLocaleString('ru') }} {{ plural(r.shiki_votes, 'оценка', 'оценки', 'оценок') }} на Shikimori</template>
              <template v-if="r.favorites"> · ♥ {{ r.favorites.toLocaleString('ru') }} в избранном AniLibria</template>
            </div>
          </div>
        </aside>
      </div>

      <!-- франшиза: хронология -->
      <div v-else-if="tab === 'franchise'" class="tab-pane">
        <div class="timeline">
          <router-link v-for="(x, i) in franchise" :key="x.id" :to="`/anime/${x.alias}`" class="tl-item" :class="{ current: x.current }">
            <div class="tl-dot">{{ i + 1 }}</div>
            <img :src="x.poster_small" alt="" class="tl-poster" loading="lazy" draggable="false" />
            <div class="tl-text">
              <div class="tl-title">{{ x.title }}</div>
              <div class="muted">{{ [x.year, x.type, x.episodes_total && `${x.episodes_total} эп.`].filter(Boolean).join(' · ') }}</div>
            </div>
            <v-chip v-if="x.current" size="small" color="primary" variant="flat">Вы здесь</v-chip>
            <span v-else-if="x.shiki" class="d-flex align-center ga-1 font-weight-bold"><v-icon size="16" :color="scoreColor(x.shiki)">mdi-star</v-icon>{{ x.shiki.toFixed(1) }}</span>
          </router-link>
        </div>
      </div>

      <!-- похожие -->
      <div v-else-if="tab === 'similar'" class="tab-pane">
        <div class="grid">
          <AnimeCard v-for="it in r.similar" :key="it.id" :item="it" />
        </div>
      </div>
      </div>

    </div>
  </template>
</template>
