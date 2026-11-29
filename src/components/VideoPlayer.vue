<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import Hls from 'hls.js';
import { useDisplay } from 'vuetify';
import { fmtTime } from '@/utils';

/**
 * Плеер с собственными контролами:
 * таймлайн с буфером и подсветкой опенинга/эндинга, превью времени при наведении, громкость,
 * скорость, качество, PiP, театральный режим, полноэкранный режим, авто-скрытие контролов,
 * двойной тап на мобильном, горячие клавиши с подсказками на экране, Media Session (медиа-клавиши ОС),
 * пропуск опенинга/эндинга, карточка следующей серии с отсчётом, плашка «Продолжено с …».
 */
const props = defineProps({
  src: String,
  startAt: { type: Number, default: 0 },
  opening: Object,
  ending: Object,
  title: String, // название аниме
  subtitle: String, // «3 серия — Название»
  poster: String,
  hasNext: Boolean,
  hasPrev: Boolean,
  next: Object, // { ordinal, name, preview }
  qualities: { type: Array, default: () => [] },
  quality: Number,
  settings: { type: Object, required: true }, // autoplay, autoskip, autoskipEnding, volume, muted, speed, theater
});
const emit = defineEmits(['progress', 'next', 'prev', 'quality', 'settings']);

const wrap = ref(null);
const video = ref(null);
const seekEl = ref(null);

// ---------- состояние ----------
const playing = ref(false);
const waiting = ref(true);
const time = ref(0);
const duration = ref(0);
const buffered = ref(0);
const volume = ref(props.settings.volume ?? 1);
const muted = ref(!!props.settings.muted);
const rate = ref(props.settings.speed || 1);
const fullscreen = ref(false);
// Меню скорости/качества/настроек живут внутри плеера (чтобы работать в полноэкранном режиме).
// Но на телефоне маленький плеер ниже самого меню, и рамка плеера его обрезала — тогда меню выводим поверх страницы
const { xs, height: viewH } = useDisplay();
const menuAttach = computed(() => (fullscreen.value || (!xs.value && viewH.value >= 500) ? wrap.value : false));
const pip = ref(false);
const error = ref('');
const ended = ref(false);
const idle = ref(false);
const menu = ref(null); // 'speed' | 'quality' | 'settings' | null
const help = ref(false);
const osd = ref(null); // { icon, text }
const ripple = ref(null); // { side, text }
const resumed = ref(0); // > 0 — показываем плашку «Продолжено с …»
const scrub = ref(null); // время при перетаскивании ползунка
const hover = ref(null); // { t, x }
const showSkip = ref(false);
const showSkipEnd = ref(false);
const showNext = ref(false);
const countdown = ref(0);
const COUNT = 8;
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

let hls = null;
let netRetries = 0;
let cdTimer = null;
let idleTimer = null;
let osdTimer = null;
let rippleTimer = null;
let resumeTimer = null;
let skippedOp = false;
let skippedEd = false;
let nextDismissed = false;

const shownTime = computed(() => scrub.value ?? time.value);
const playedPct = computed(() => (duration.value ? (shownTime.value / duration.value) * 100 : 0));
const bufferPct = computed(() => (duration.value ? (buffered.value / duration.value) * 100 : 0));
const seg = (s) => {
  if (!s || s.start == null || !duration.value) return null;
  const stop = s.stop ?? duration.value;
  return { left: (s.start / duration.value) * 100 + '%', width: ((stop - s.start) / duration.value) * 100 + '%' };
};
const opSeg = computed(() => seg(props.opening));
const edSeg = computed(() => seg(props.ending));
const volIcon = computed(() => (muted.value || volume.value === 0 ? 'mdi-volume-off' : volume.value < 0.5 ? 'mdi-volume-medium' : 'mdi-volume-high'));
const controlsShown = computed(() => !playing.value || !idle.value || !!menu.value || help.value || scrub.value != null);

// ---------- загрузка источника ----------
function stopCountdown() {
  clearInterval(cdTimer);
  cdTimer = null;
  countdown.value = 0;
}

function load(src, startAt) {
  stopCountdown();
  showSkip.value = showSkipEnd.value = showNext.value = false;
  skippedOp = skippedEd = nextDismissed = false;
  error.value = '';
  ended.value = false;
  waiting.value = true;
  netRetries = 0;
  time.value = startAt > 0 ? startAt : 0;
  buffered.value = 0;
  hls?.destroy();
  hls = null;
  const v = video.value;
  if (!v) return;
  if (!src) {
    error.value = 'Видео для этой серии недоступно';
    waiting.value = false;
    return;
  }
  if (Hls.isSupported()) {
    hls = new Hls({ maxBufferLength: 45, startPosition: startAt > 0 ? startAt : -1, capLevelToPlayerSize: false });
    hls.loadSource(src);
    hls.attachMedia(v);
    hls.on(Hls.Events.MANIFEST_PARSED, () => play());
    hls.on(Hls.Events.ERROR, (_, d) => {
      if (!d.fatal) return;
      if (d.type === Hls.ErrorTypes.NETWORK_ERROR && netRetries++ < 4) setTimeout(() => hls?.startLoad(), 800 * netRetries);
      else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
      else {
        error.value = 'Не удалось загрузить видео';
        waiting.value = false;
      }
    });
  } else if (v.canPlayType('application/vnd.apple.mpegurl')) {
    v.src = src;
    v.addEventListener('loadedmetadata', () => { if (startAt > 0) v.currentTime = startAt; play(); }, { once: true });
  } else {
    error.value = 'Браузер не поддерживает воспроизведение HLS';
    waiting.value = false;
  }
  if (startAt > 0) {
    resumed.value = startAt;
    clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => (resumed.value = 0), 7000);
  } else resumed.value = 0;
}

watch(() => props.src, (s) => load(s, props.startAt));
const retry = () => load(props.src, time.value);

// ---------- базовые действия ----------
function play() {
  const p = video.value?.play();
  p?.catch(() => { playing.value = false; waiting.value = false; }); // автоплей заблокирован — покажем большую кнопку
}
function toggle() {
  const v = video.value;
  if (!v) return;
  if (ended.value) { v.currentTime = 0; ended.value = false; }
  v.paused ? play() : v.pause();
}
function seekTo(t, show = true) {
  const v = video.value;
  if (!v || !duration.value) return;
  const fwd = t > v.currentTime;
  v.currentTime = Math.max(0, Math.min(duration.value - 0.5, t));
  time.value = v.currentTime;
  if (show) flash(fwd ? 'mdi-fast-forward' : 'mdi-rewind', fmtTime(v.currentTime));
}
function seekBy(d) {
  seekTo((video.value?.currentTime || 0) + d, false);
  flash(d > 0 ? 'mdi-fast-forward-10' : 'mdi-rewind-10', `${d > 0 ? '+' : '−'}${Math.abs(d)} с`);
}
function setVolume(v, show = true) {
  const el = video.value;
  if (!el) return;
  el.volume = Math.max(0, Math.min(1, v));
  el.muted = el.volume === 0;
  if (show) flash(el.muted ? 'mdi-volume-off' : 'mdi-volume-high', `${Math.round(el.volume * 100)}%`);
}
function toggleMute() {
  const el = video.value;
  if (!el) return;
  el.muted = !el.muted;
  if (!el.muted && el.volume === 0) el.volume = 0.5;
  flash(el.muted ? 'mdi-volume-off' : 'mdi-volume-high', el.muted ? 'Без звука' : `${Math.round(el.volume * 100)}%`);
}
function setRate(r) {
  if (video.value) video.value.playbackRate = r;
  menu.value = null;
  flash('mdi-speedometer', `${r}×`);
  emit('settings', { speed: r });
}
function stepRate(dir) {
  const i = SPEEDS.indexOf(rate.value);
  const n = SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, (i < 0 ? 2 : i) + dir))];
  setRate(n);
}
function setQuality(q) {
  menu.value = null;
  if (q !== props.quality) emit('quality', q);
}
async function toggleFs() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (wrap.value?.requestFullscreen) {
      await wrap.value.requestFullscreen();
      if (isTouch) screen.orientation?.lock?.('landscape').catch(() => {});
    } else video.value?.webkitEnterFullscreen?.(); // iPhone
  } catch {}
}
async function togglePip() {
  try {
    if (document.pictureInPictureElement) await document.exitPictureInPicture();
    else await video.value?.requestPictureInPicture();
  } catch {}
}
const pipSupported = typeof document !== 'undefined' && !!document.pictureInPictureEnabled;
const toggleTheater = () => emit('settings', { theater: !props.settings.theater });
const skipOpening = () => { if (props.opening?.stop) seekTo(props.opening.stop, false); showSkip.value = false; };
function skipEnding() {
  showSkipEnd.value = false;
  if (props.hasNext) emit('next');
  else if (props.ending?.stop) seekTo(props.ending.stop, false);
}
function dismissNext() {
  nextDismissed = true;
  showNext.value = false;
  stopCountdown();
}

// ---------- экранные подсказки ----------
function flash(icon, text) {
  osd.value = { icon, text, k: Date.now() };
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => (osd.value = null), 700);
}
function poke() {
  idle.value = false;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => (idle.value = true), isTouch ? 3500 : 2500);
}

// ---------- события <video> ----------
function onTime() {
  const v = video.value;
  if (!v) return;
  time.value = v.currentTime;
  const t = v.currentTime, d = v.duration;
  emit('progress', { t, d, force: false });

  const op = props.opening;
  const inOp = op?.stop && t >= op.start && t < op.stop - 1;
  if (inOp && props.settings.autoskip && !skippedOp) {
    skippedOp = true;
    seekTo(op.stop, false);
    flash('mdi-skip-forward', 'Опенинг пропущен');
  }
  showSkip.value = !!inOp && !props.settings.autoskip;

  const ed = props.ending;
  const inEd = ed?.start != null && t >= ed.start && t < (ed.stop ?? d) - 1;
  if (inEd && props.settings.autoskipEnding && props.hasNext && !skippedEd) {
    skippedEd = true;
    emit('next');
    return;
  }
  showSkipEnd.value = !!inEd && !showNext.value;
  const endStart = ed?.start ?? (d ? d - 90 : Infinity);
  if (props.hasNext && d && t >= endStart && !nextDismissed) showNext.value = true;
}
function onProgress() {
  const v = video.value;
  if (!v?.buffered.length) return;
  for (let i = v.buffered.length - 1; i >= 0; i--) {
    if (v.buffered.start(i) <= v.currentTime + 0.5) { buffered.value = v.buffered.end(i); return; }
  }
}
function onEnded() {
  ended.value = true;
  emit('progress', { t: video.value?.currentTime || 0, d: video.value?.duration || 0, force: true });
  if (!props.hasNext || nextDismissed) return;
  showNext.value = true;
  if (!props.settings.autoplay) return;
  stopCountdown();
  const started = Date.now();
  cdTimer = setInterval(() => {
    countdown.value = Math.min(COUNT, (Date.now() - started) / 1000);
    if (countdown.value >= COUNT) { stopCountdown(); emit('next'); }
  }, 100);
}
function onPause() {
  playing.value = false;
  idle.value = false;
  const v = video.value;
  if (v) emit('progress', { t: v.currentTime, d: v.duration, force: true });
}
function onPlay() {
  playing.value = true;
  ended.value = false;
  stopCountdown();
  poke();
}
let volTimer;
function onVolume() {
  const v = video.value;
  if (!v) return;
  volume.value = v.volume;
  muted.value = v.muted;
  clearTimeout(volTimer);
  volTimer = setTimeout(() => emit('settings', { volume: v.volume, muted: v.muted }), 600);
}
function onMeta() {
  const v = video.value;
  duration.value = v.duration || 0;
  v.playbackRate = rate.value;
}

// ---------- таймлайн ----------
function timeAt(e) {
  const r = seekEl.value.getBoundingClientRect();
  const x = Math.max(0, Math.min(r.width, e.clientX - r.left));
  return { t: (x / r.width) * duration.value, x };
}
function seekDown(e) {
  if (!duration.value) return;
  seekEl.value.setPointerCapture(e.pointerId);
  scrub.value = timeAt(e).t;
}
function seekMove(e) {
  if (!duration.value) return;
  const h = timeAt(e);
  hover.value = h;
  if (scrub.value != null) scrub.value = h.t;
}
function seekUp() {
  if (scrub.value == null) return;
  seekTo(scrub.value, false);
  scrub.value = null;
}
const hoverLabel = computed(() => {
  if (!hover.value) return '';
  const t = hover.value.t;
  if (props.opening?.stop && t >= props.opening.start && t < props.opening.stop) return 'Опенинг';
  if (props.ending?.start != null && t >= props.ending.start) return 'Эндинг';
  return '';
});
function seekKey(e) {
  if (e.key === 'ArrowRight') { e.preventDefault(); e.stopPropagation(); seekBy(5); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); seekBy(-5); }
}

// ---------- клики и тапы по видео ----------
let lastTap = { t: 0, side: '' };
let tapTimer = null;
function onSurface(e) {
  if (e.target.closest('.vp-controls, .vp-overlay, .vp-menu, .v-overlay, .vp-help, .vp-top, button')) return;
  if (menu.value) { menu.value = null; return; } // клик мимо открытого меню только закрывает его
  if (e.pointerType !== 'touch') {
    toggle();
    poke();
    return;
  }
  // тач: одиночный тап — показать/скрыть контролы, двойной слева/справа — перемотка, в центре — пауза
  const r = wrap.value.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width;
  const side = x < 0.35 ? 'left' : x > 0.65 ? 'right' : 'center';
  const now = Date.now();
  if (now - lastTap.t < 300 && lastTap.side === side) {
    clearTimeout(tapTimer);
    lastTap = { t: 0, side: '' };
    if (side === 'center') toggle();
    else {
      seekTo((video.value?.currentTime || 0) + (side === 'right' ? 10 : -10), false);
      ripple.value = { side, text: side === 'right' ? '+10 с' : '−10 с', k: now };
      clearTimeout(rippleTimer);
      rippleTimer = setTimeout(() => (ripple.value = null), 600);
    }
    return;
  }
  lastTap = { t: now, side };
  clearTimeout(tapTimer);
  tapTimer = setTimeout(() => {
    if (controlsShown.value && playing.value) { idle.value = true; clearTimeout(idleTimer); }
    else poke();
  }, 260);
}
function onDbl(e) {
  if (e.target.closest('.vp-controls, .vp-overlay, .vp-menu, .vp-help, button')) return;
  if (!isTouch) toggleFs();
}

// ---------- клавиатура ----------
// Кнопки плеера не забирают фокус при клике мышью: иначе пробел и «жмёт» кнопку, и ставит паузу
function noFocus(e) {
  if (e.target.closest('button, .vp-seek')) e.preventDefault();
}
// Пробел/Enter по кнопке внутри плеера срабатывает на keyup — гасим, пауза уже обработана в keydown
function onKeyUp(e) {
  if ((e.code === 'Space' || e.code === 'KeyK') && e.target.closest?.('.vp button')) e.preventDefault();
}
function onKey(e) {
  if (e.target.closest('input, textarea, select, [role="dialog"], .v-overlay') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.code;
  const stop = () => e.preventDefault();
  if (k === 'Space' || k === 'KeyK') { stop(); toggle(); flash(video.value?.paused ? 'mdi-pause' : 'mdi-play', ''); }
  else if (k === 'ArrowRight' || k === 'KeyL') { stop(); seekBy(10); }
  else if (k === 'ArrowLeft' || k === 'KeyJ') { stop(); seekBy(-10); }
  else if (k === 'ArrowUp') { stop(); setVolume((video.value?.volume || 0) + 0.1); }
  else if (k === 'ArrowDown') { stop(); setVolume((video.value?.volume || 0) - 0.1); }
  else if (k === 'KeyF') toggleFs();
  else if (k === 'KeyM') toggleMute();
  else if (k === 'KeyT') toggleTheater();
  else if (k === 'KeyI') togglePip();
  else if (k === 'KeyS') { if (showSkipEnd.value) skipEnding(); else if (props.opening?.stop) skipOpening(); }
  else if (k === 'KeyN' && props.hasNext) emit('next');
  else if (k === 'KeyP' && e.shiftKey && props.hasPrev) emit('prev');
  else if (k === 'Period' && e.shiftKey) stepRate(1);
  else if (k === 'Comma' && e.shiftKey) stepRate(-1);
  else if (/^Digit\d$/.test(k) && !e.shiftKey) { seekTo((duration.value * Number(k.slice(5))) / 10, true); }
  else if (e.key === '?') help.value = !help.value;
  else if (k === 'Escape') { menu.value = null; help.value = false; }
  else return;
  poke();
}

// ---------- Media Session: медиа-клавиши и шторка ОС ----------
function mediaSession() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: props.subtitle || '',
      artist: props.title || '',
      album: 'YumeFlix',
      artwork: props.poster ? [{ src: props.poster, sizes: '512x512' }] : [],
    });
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => play());
    ms.setActionHandler('pause', () => video.value?.pause());
    ms.setActionHandler('seekbackward', () => seekBy(-10));
    ms.setActionHandler('seekforward', () => seekBy(10));
    ms.setActionHandler('nexttrack', props.hasNext ? () => emit('next') : null);
    ms.setActionHandler('previoustrack', props.hasPrev ? () => emit('prev') : null);
  } catch {}
}
watch(() => [props.subtitle, props.hasNext, props.hasPrev], mediaSession);

// ---------- жизненный цикл ----------
const onFs = () => (fullscreen.value = document.fullscreenElement === wrap.value);

defineExpose({
  seek: (t) => seekTo(t, false),
  currentTime: () => video.value?.currentTime || 0,
});

onMounted(() => {
  const v = video.value;
  v.volume = volume.value;
  v.muted = muted.value;
  load(props.src, props.startAt);
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);
  document.addEventListener('fullscreenchange', onFs);
  mediaSession();
  poke();
});
onBeforeUnmount(() => {
  [cdTimer, idleTimer, osdTimer, rippleTimer, resumeTimer, tapTimer, volTimer].forEach((t) => { clearTimeout(t); clearInterval(t); });
  document.removeEventListener('keydown', onKey);
  document.removeEventListener('keyup', onKeyUp);
  document.removeEventListener('fullscreenchange', onFs);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
  hls?.destroy();
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
});
</script>

<template>
  <div
    ref="wrap"
    class="vp"
    :class="{ 'vp--hide': !controlsShown, 'vp--fs': fullscreen, 'vp--paused': !playing }"
    tabindex="-1"
    @pointermove="(e) => e.pointerType === 'mouse' && poke()"
    @pointerup="onSurface"
    @dblclick="onDbl"
    @mousedown="noFocus"
    @mouseleave="playing && (idle = true)"
  >
    <video
      ref="video"
      playsinline
      preload="auto"
      :poster="poster"
      @timeupdate="onTime"
      @progress="onProgress"
      @loadedmetadata="onMeta"
      @durationchange="duration = video.duration || 0"
      @play="onPlay"
      @pause="onPause"
      @waiting="waiting = true"
      @playing="waiting = false"
      @canplay="waiting = false"
      @seeked="onProgress"
      @ended="onEnded"
      @volumechange="onVolume"
      @ratechange="rate = video.playbackRate"
      @enterpictureinpicture="pip = true"
      @leavepictureinpicture="pip = false"
    />

    <!-- состояние по центру -->
    <div v-if="waiting && !error" class="vp-center"><v-progress-circular indeterminate size="64" width="5" color="white" /></div>
    <button v-else-if="!playing && !error && !ended" class="vp-center vp-bigplay" aria-label="Воспроизвести" @click.stop="toggle">
      <v-icon size="44">mdi-play</v-icon>
    </button>
    <div v-if="ended && !showNext" class="vp-center">
      <button class="vp-bigplay" aria-label="Смотреть снова" @click.stop="toggle"><v-icon size="40">mdi-replay</v-icon></button>
    </div>

    <transition name="vp-osd">
      <div v-if="osd" :key="osd.k" class="vp-osd">
        <v-icon size="34">{{ osd.icon }}</v-icon>
        <span v-if="osd.text">{{ osd.text }}</span>
      </div>
    </transition>
    <transition name="vp-osd">
      <div v-if="ripple" :key="ripple.k" class="vp-ripple" :class="ripple.side">
        <v-icon size="30">{{ ripple.side === 'right' ? 'mdi-fast-forward' : 'mdi-rewind' }}</v-icon>{{ ripple.text }}
      </div>
    </transition>

    <!-- ошибка -->
    <div v-if="error" class="vp-error">
      <v-icon size="48" class="mb-3">mdi-video-off-outline</v-icon>
      <div class="text-h6 font-weight-bold mb-1">{{ error }}</div>
      <div class="muted mb-4">Проверьте соединение или выберите другое качество</div>
      <div class="d-flex ga-2 justify-center flex-wrap">
        <v-btn color="primary" prepend-icon="mdi-refresh" @click.stop="retry">Повторить</v-btn>
        <v-btn v-for="q in qualities.filter((x) => x !== quality)" :key="q" variant="tonal" @click.stop="setQuality(q)">{{ q }}p</v-btn>
      </div>
    </div>

    <!-- верхняя полоса -->
    <div class="vp-top">
      <div class="vp-top-title">{{ title }}</div>
      <div class="vp-top-sub">{{ subtitle }}</div>
    </div>

    <!-- плашка «продолжено с» -->
    <transition name="vp-slide">
      <div v-if="resumed" class="vp-resume vp-overlay">
        <v-icon size="18">mdi-history</v-icon>
        Продолжено с {{ fmtTime(resumed) }}
        <button class="vp-link" @click.stop="seekTo(0, false); resumed = 0">С начала</button>
      </div>
    </transition>

    <!-- пропуски и следующая серия -->
    <div class="vp-overlay vp-actions">
      <transition name="vp-slide">
        <button v-if="showSkip" class="vp-pill" @click.stop="skipOpening">Пропустить опенинг <v-icon size="18">mdi-skip-forward</v-icon></button>
      </transition>
      <transition name="vp-slide">
        <button v-if="showSkipEnd && !showNext" class="vp-pill" @click.stop="skipEnding">
          {{ hasNext ? 'Следующая серия' : 'Пропустить эндинг' }} <v-icon size="18">mdi-skip-next</v-icon>
        </button>
      </transition>
      <transition name="vp-slide">
        <div v-if="showNext && next" class="vp-next">
          <div class="vp-next-thumb">
            <img v-if="next.preview" :src="next.preview" alt="" />
            <div v-else class="vp-next-ph">{{ next.ordinal }}</div>
            <svg v-if="countdown" class="vp-ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="16" :style="{ strokeDashoffset: 100 - (countdown / COUNT) * 100 }" /></svg>
          </div>
          <div class="vp-next-body">
            <div class="vp-next-label">{{ countdown ? `Следующая через ${Math.ceil(COUNT - countdown)} с` : 'Следующая серия' }}</div>
            <div class="vp-next-title">{{ next.ordinal }} серия<template v-if="next.name"> · {{ next.name }}</template></div>
            <div class="d-flex ga-2 mt-2">
              <v-btn size="small" color="primary" prepend-icon="mdi-play" @click.stop="emit('next')">Смотреть</v-btn>
              <v-btn size="small" variant="tonal" @click.stop="dismissNext">Остаться</v-btn>
            </div>
          </div>
        </div>
      </transition>
    </div>

    <!-- подсказка по горячим клавишам -->
    <div v-if="help" class="vp-help" @click.stop>
      <div class="d-flex align-center mb-3">
        <b>Горячие клавиши</b><v-spacer /><button class="vp-btn" aria-label="Закрыть" @click="help = false"><v-icon>mdi-close</v-icon></button>
      </div>
      <div class="vp-help-grid">
        <span><kbd>Space</kbd> / <kbd>K</kbd></span><span>Пауза</span>
        <span><kbd>←</kbd> <kbd>→</kbd> / <kbd>J</kbd> <kbd>L</kbd></span><span>−10 / +10 секунд</span>
        <span><kbd>↑</kbd> <kbd>↓</kbd></span><span>Громкость</span>
        <span><kbd>M</kbd></span><span>Без звука</span>
        <span><kbd>F</kbd></span><span>Полный экран</span>
        <span><kbd>T</kbd></span><span>Театральный режим</span>
        <span><kbd>I</kbd></span><span>Картинка в картинке</span>
        <span><kbd>S</kbd></span><span>Пропустить опенинг / эндинг</span>
        <span><kbd>N</kbd> / <kbd>Shift</kbd>+<kbd>P</kbd></span><span>Следующая / предыдущая серия</span>
        <span><kbd>Shift</kbd>+<kbd>&lt;</kbd> <kbd>&gt;</kbd></span><span>Скорость</span>
        <span><kbd>0</kbd>…<kbd>9</kbd></span><span>Перейти к 0–90%</span>
        <span><kbd>?</kbd></span><span>Эта подсказка</span>
      </div>
    </div>

    <!-- панель управления -->
    <div class="vp-controls" @pointerup.stop @dblclick.stop>
      <div
        ref="seekEl"
        class="vp-seek"
        role="slider"
        tabindex="0"
        aria-label="Перемотка"
        :aria-valuemax="Math.round(duration)"
        :aria-valuenow="Math.round(shownTime)"
        :aria-valuetext="fmtTime(shownTime)"
        @pointerdown="seekDown"
        @pointermove="seekMove"
        @pointerup="seekUp"
        @pointercancel="scrub = null"
        @pointerleave="hover = null"
        @keydown="seekKey"
      >
        <div class="vp-track">
          <div class="vp-buffer" :style="{ width: bufferPct + '%' }" />
          <div v-if="opSeg" class="vp-seg" :style="opSeg" />
          <div v-if="edSeg" class="vp-seg" :style="edSeg" />
          <div class="vp-played" :style="{ width: playedPct + '%' }" />
          <div v-if="hover" class="vp-hoverline" :style="{ left: hover.x + 'px' }" />
        </div>
        <div class="vp-knob" :style="{ left: playedPct + '%' }" />
        <div v-if="hover" class="vp-tip" :style="{ left: hover.x + 'px' }">
          <span v-if="hoverLabel" class="vp-tip-label">{{ hoverLabel }}</span>{{ fmtTime(hover.t) }}
        </div>
      </div>

      <div class="vp-bar">
        <!-- на телефоне полоса узкая: «предыдущая» есть под плеером, громкость — кнопками телефона, скорость — в настройках -->
        <button v-if="hasPrev" class="vp-btn d-none d-sm-inline-flex" title="Предыдущая серия (Shift+P)" aria-label="Предыдущая серия" @click="emit('prev')"><v-icon>mdi-skip-previous</v-icon></button>
        <button class="vp-btn vp-btn-main" :title="playing ? 'Пауза (K)' : 'Смотреть (K)'" :aria-label="playing ? 'Пауза' : 'Смотреть'" @click="toggle">
          <v-icon size="30">{{ playing ? 'mdi-pause' : ended ? 'mdi-replay' : 'mdi-play' }}</v-icon>
        </button>
        <button v-if="hasNext" class="vp-btn" title="Следующая серия (N)" aria-label="Следующая серия" @click="emit('next')"><v-icon>mdi-skip-next</v-icon></button>
        <button class="vp-btn d-none d-sm-inline-flex" title="−10 с (J)" aria-label="Назад на 10 секунд" @click="seekBy(-10)"><v-icon>mdi-rewind-10</v-icon></button>
        <button class="vp-btn d-none d-sm-inline-flex" title="+10 с (L)" aria-label="Вперёд на 10 секунд" @click="seekBy(10)"><v-icon>mdi-fast-forward-10</v-icon></button>

        <div v-if="!isTouch" class="vp-vol">
          <button class="vp-btn" :title="muted ? 'Включить звук (M)' : 'Выключить звук (M)'" aria-label="Звук" @click="toggleMute"><v-icon>{{ volIcon }}</v-icon></button>
          <input
            class="vp-vol-range"
            type="range"
            min="0"
            max="1"
            step="0.02"
            :value="muted ? 0 : volume"
            aria-label="Громкость"
            :style="{ '--v': (muted ? 0 : volume) * 100 + '%' }"
            @input="(e) => setVolume(+e.target.value, false)"
          />
        </div>

        <div class="vp-time">{{ fmtTime(shownTime) }} <span>/ {{ fmtTime(duration) }}</span></div>
        <div class="flex-grow-1" />

        <button v-if="opening?.stop && time < opening.stop" class="vp-chip d-none d-md-inline-flex" title="Пропустить опенинг (S)" @click="skipOpening">
          <v-icon size="16">mdi-skip-forward</v-icon> Опенинг
        </button>

        <!-- скорость -->
        <v-menu :model-value="menu === 'speed'" :attach="menuAttach" location="top end" offset="10" @update:model-value="(v) => (menu = v ? 'speed' : null)">
          <template #activator="{ props: act }">
            <button v-bind="act" class="vp-btn vp-text-btn d-none d-sm-inline-flex" title="Скорость (Shift + < >)" aria-label="Скорость">{{ rate }}×</button>
          </template>
          <div class="vp-menu">
            <div class="vp-menu-title">Скорость</div>
            <button v-for="s in SPEEDS" :key="s" class="vp-menu-item" :class="{ on: s === rate }" @click="setRate(s)">
              {{ s === 1 ? 'Обычная' : s + '×' }} <v-icon v-if="s === rate" size="18">mdi-check</v-icon>
            </button>
          </div>
        </v-menu>

        <!-- качество -->
        <v-menu v-if="qualities.length > 1" :model-value="menu === 'quality'" :attach="menuAttach" location="top end" offset="10" @update:model-value="(v) => (menu = v ? 'quality' : null)">
          <template #activator="{ props: act }">
            <button v-bind="act" class="vp-btn vp-text-btn" title="Качество" aria-label="Качество">
              {{ quality }}p<span v-if="quality >= 1080" class="vp-hd">HD</span>
            </button>
          </template>
          <div class="vp-menu">
            <div class="vp-menu-title">Качество</div>
            <button v-for="q in [...qualities].reverse()" :key="q" class="vp-menu-item" :class="{ on: q === quality }" @click="setQuality(q)">
              {{ q }}p <span v-if="q >= 1080" class="vp-hd">HD</span><v-icon v-if="q === quality" size="18" class="ml-auto">mdi-check</v-icon>
            </button>
          </div>
        </v-menu>

        <!-- настройки -->
        <v-menu :model-value="menu === 'settings'" :attach="menuAttach" location="top end" offset="10" :close-on-content-click="false" @update:model-value="(v) => (menu = v ? 'settings' : null)">
          <template #activator="{ props: act }">
            <button v-bind="act" class="vp-btn" title="Настройки" aria-label="Настройки"><v-icon>mdi-cog-outline</v-icon></button>
          </template>
          <div class="vp-menu vp-menu-wide">
            <!-- скорость на телефоне живёт здесь (в полосе управления для неё нет места) -->
            <div class="d-sm-none">
              <div class="vp-menu-title">Скорость</div>
              <div class="vp-speed-row">
                <button v-for="s in SPEEDS" :key="s" class="vp-chip" :class="{ on: s === rate }" @click="setRate(s)">{{ s }}×</button>
              </div>
            </div>
            <div class="vp-menu-title">Настройки</div>
            <label class="vp-menu-switch">
              <span>Автовоспроизведение<small>следующая серия через 8 с</small></span>
              <v-switch :model-value="settings.autoplay" density="compact" @update:model-value="(v) => emit('settings', { autoplay: v })" />
            </label>
            <label class="vp-menu-switch">
              <span>Пропускать опенинг<small>если он размечен</small></span>
              <v-switch :model-value="settings.autoskip" density="compact" @update:model-value="(v) => emit('settings', { autoskip: v })" />
            </label>
            <label class="vp-menu-switch">
              <span>Пропускать эндинг<small>сразу к следующей серии</small></span>
              <v-switch :model-value="settings.autoskipEnding" density="compact" @update:model-value="(v) => emit('settings', { autoskipEnding: v })" />
            </label>
            <button v-if="!isTouch" class="vp-menu-item" @click="help = true"><v-icon size="18">mdi-keyboard-outline</v-icon> Горячие клавиши <kbd class="ml-auto">?</kbd></button>
          </div>
        </v-menu>

        <button v-if="pipSupported" class="vp-btn d-none d-sm-inline-flex" title="Картинка в картинке (I)" aria-label="Картинка в картинке" @click="togglePip">
          <v-icon>{{ pip ? 'mdi-picture-in-picture-bottom-right-outline' : 'mdi-picture-in-picture-bottom-right' }}</v-icon>
        </button>
        <button v-if="!fullscreen" class="vp-btn d-none d-lg-inline-flex" :title="settings.theater ? 'Обычный режим (T)' : 'Театральный режим (T)'" aria-label="Театральный режим" @click="toggleTheater">
          <v-icon>{{ settings.theater ? 'mdi-rectangle-outline' : 'mdi-panorama-variant-outline' }}</v-icon>
        </button>
        <button class="vp-btn" :title="fullscreen ? 'Выйти из полноэкранного режима (F)' : 'Полный экран (F)'" aria-label="Полный экран" @click="toggleFs">
          <v-icon>{{ fullscreen ? 'mdi-fullscreen-exit' : 'mdi-fullscreen' }}</v-icon>
        </button>
      </div>
    </div>
  </div>
</template>
