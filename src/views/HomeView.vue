<script setup>
import { ref, computed, onActivated } from 'vue';
import { api } from '@/api';
import { toast } from '@/composables/toast';
import { useDisplay } from 'vuetify';
import HeroSlider from '@/components/HeroSlider.vue';
import MobileHero from '@/components/MobileHero.vue';
import MediaRail from '@/components/MediaRail.vue';
import AnimeCard from '@/components/AnimeCard.vue';
import ContinueCard from '@/components/ContinueCard.vue';
import ErrorState from '@/components/ErrorState.vue';

defineOptions({ name: 'HomeView' });

// телефон и планшет — карточки, которые листаются пальцем; компьютер — большой слайдер
const { mdAndUp } = useDisplay();
const d = ref(null);
const error = ref('');

async function load() {
  try {
    error.value = '';
    d.value = await api.get('/api/home', { ttl: 60 });
  } catch (e) {
    error.value = e.message;
  }
}
onActivated(load); // срабатывает и при первом показе, и при возврате на главную

// слайдер: то, что вы сейчас смотрите; если истории ещё нет — рекомендации
const heroMode = computed(() => (d.value?.continue.length ? 'continue' : 'featured'));
const heroItems = computed(() =>
  heroMode.value === 'continue' ? d.value.continue.slice(0, 8) : (d.value?.recommended.items || []).slice(0, 6)
);
// то, что уже показано в слайдере, в ленте рекомендаций не повторяем
const recItems = computed(() => (heroMode.value === 'featured' ? d.value.recommended.items.slice(6) : d.value.recommended.items));

async function dismiss(item) {
  await api.post('/api/me/dismiss', { releaseId: item.id });
  d.value.continue = d.value.continue.filter((x) => x.id !== item.id);
  api.invalidate('/api/home');
  toast('Убрано из «Продолжить просмотр»', { icon: 'mdi-close-circle-outline' });
}
</script>

<template>
  <ErrorState v-if="error && !d" :message="error" @retry="load" />

  <template v-else-if="!d">
    <section v-if="!mdAndUp" class="mh">
      <div class="mh-head"><div class="sk" style="width: 210px; height: 26px; border-radius: 8px" /></div>
      <div class="mh-track"><div class="mh-card sk" /><div class="mh-card sk" /></div>
    </section>
    <section v-else class="hs">
      <div class="hs-inner">
        <div class="hs-main">
          <div class="w-100" style="max-width: 620px">
            <div class="sk" style="width: 190px; height: 28px" />
            <div class="sk" style="width: 85%; height: 56px; margin-top: 18px" />
            <div class="sk sk-line" style="width: 60%" />
            <div class="sk" style="width: 100%; max-width: 460px; height: 70px; margin-top: 22px" />
            <div class="sk" style="width: 300px; height: 56px; margin-top: 24px" />
          </div>
        </div>
      </div>
    </section>
    <MediaRail loading /><MediaRail loading /><MediaRail loading />
  </template>

  <template v-else>
    <template v-if="heroItems.length">
      <HeroSlider v-if="mdAndUp" :items="heroItems" :mode="heroMode" />
      <MobileHero v-else :items="heroItems" :mode="heroMode" />
    </template>

    <!-- полная лента нужна, только если в слайдер влезло не всё -->
    <MediaRail v-if="d.continue.length > 8" title="Продолжить просмотр" icon="mdi-history" wide more="/me">
      <ContinueCard v-for="it in d.continue" :key="it.id" :item="it" @dismiss="dismiss" />
    </MediaRail>

    <MediaRail
      v-if="recItems.length"
      :title="d.recommended.personal ? 'Для вас' : 'С чего начать'"
      :subtitle="d.recommended.personal ? 'на основе того, что вы смотрели и лайкали' : 'посмотрите что-нибудь, и подборка станет персональной'"
      icon="mdi-auto-fix"
    >
      <AnimeCard v-for="it in recItems" :key="it.id" :item="it" because />
    </MediaRail>

    <MediaRail v-if="d.latest.length" title="Новые серии" icon="mdi-new-box" :more="{ path: '/catalog', query: { sort: 'FRESH_AT_DESC' } }">
      <AnimeCard v-for="it in d.latest" :key="it.id" :item="it" />
    </MediaRail>

    <MediaRail title="Хиты всех времён" subtitle="рейтинг Shikimori + популярность" icon="mdi-trophy" more="/top">
      <AnimeCard v-for="(it, i) in d.hits" :key="it.id" :item="it" :rank="i + 1" />
    </MediaRail>

    <MediaRail v-if="d.ongoing.length" title="Сейчас выходят" icon="mdi-broadcast" more="/schedule">
      <AnimeCard v-for="it in d.ongoing" :key="it.id" :item="it" />
    </MediaRail>

    <MediaRail v-if="d.ecchi?.length" title="Топ этти" subtitle="18+" icon="mdi-fire-circle" :more="{ path: '/top', query: { tab: 'ecchi' } }">
      <AnimeCard v-for="(it, i) in d.ecchi" :key="it.id" :item="it" :rank="i + 1" />
    </MediaRail>

    <MediaRail v-else-if="d.ecchiLocked" title="Топ этти" subtitle="18+" icon="mdi-fire-circle">
      <router-link :to="{ path: '/top', query: { tab: 'ecchi' } }" class="locked" draggable="false">
        <div>
          <v-icon size="44" color="primary" class="mb-2">mdi-lock-outline</v-icon>
          <div class="font-weight-bold mb-1">Только 18+</div>
          <div class="text-caption">Подтвердите возраст, чтобы открыть подборку</div>
        </div>
      </router-link>
    </MediaRail>
  </template>
</template>
