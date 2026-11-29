<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import Hls from 'hls.js';
import { useDisplay } from 'vuetify';
import { fmtTime } from '@/utils';
import PlayerSettings from './PlayerSettings.vue';
import { isStandalone, installOpen } from '@/composables/install';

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
const menuAttach = computed(() => (fullscreen.value || immersive.value || (!xs.value && viewH.value >= 500) ? wrap.value : false));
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
const isIOS = typeof navigator !== 'undefined' && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const pref = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const savePref = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// ---------- телефон: режим «на весь экран» без Fullscreen API (iPhone), поворот, жесты ----------
// iPhone умеет разворачивать на весь экран только сам <video> (системный плеер без наших функций),
// а ориентацию экрана сайту менять не даёт. Поэтому плеер растягиваем поверх страницы сами и по кнопке
// поворачиваем на 90° — можно смотреть горизонтально, не включая автоповорот.
const immersive = ref(false);
const expanded = computed(() => fullscreen.value || immersive.value);
const portrait = ref(typeof window === 'undefined' || window.matchMedia('(orientation: portrait)').matches);
const rotated = ref(false);
const rotDir = ref(pref('yf_rot_dir', '90') === '-90' ? -90 : 90);
// поворачиваем, только пока телефон держат вертикально (повернули телефон сами — CSS-поворот не нужен)
const rotActive = computed(() => immersive.value && rotated.value && portrait.value);
const fill = ref(false); // видео на весь экран без чёрных полос (с обрезкой краёв)
const locked = ref(false); // блокировка от случайных касаний
const lockHint = ref(false);
const sheet = ref(false); // настройки для телефона
const boost = ref(false); // удержание пальцем — 2×
const drag = ref(null); // перемотка свайпом: { t, d }
const airplay = ref(false);
const sleep = ref(0); // таймер сна: 0 — выкл, -1 — конец серии, иначе минуты
const sleepLeft = ref(null);
// iPhone в обычной вкладке: панели браузера сайту не убрать — подсказываем про экран «Домой» (там их нет)
const inBrowserTab = isIOS && !isStandalone();
const pwaHint = ref(false);
const remain = ref(pref('yf_remain', '0') === '1');
function toggleRemain() {
  remain.value = !remain.value;
  savePref('yf_remain', remain.value ? '1' : '0');
}

let hls = null;
let netRetries = 0;
let mediaRetries = 0;
let onNativeMeta = null; // обработчик loadedmetadata встроенного HLS (снимаем при следующей загрузке)
let qualitySwitch = null; // смена качества: { paused } — сохраняем паузу и не показываем «Продолжено с…»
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
const controlsShown = computed(
  () => !locked.value && !boost.value && (!playing.value || !idle.value || !!menu.value || help.value || sheet.value || scrub.value != null),
);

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
  mediaRetries = 0;
  time.value = startAt > 0 ? startAt : 0;
  buffered.value = 0;
  hls?.destroy();
  hls = null;
  const v = video.value;
  if (!v) return;
  // смена качества: пауза остаётся паузой; новая серия — играем сразу
  const sw = qualitySwitch;
  qualitySwitch = null;
  const start = () => { if (!sw?.paused) play(); else { waiting.value = false; } };
  // прошлый источник встроенного HLS: снимаем его обработчик и останавливаем загрузку
  if (onNativeMeta) { v.removeEventListener('loadedmetadata', onNativeMeta); onNativeMeta = null; }
  if (v.getAttribute('src')) { v.removeAttribute('src'); v.load(); }
  if (!src) {
    error.value = 'Видео для этой серии недоступно';
    waiting.value = false;
    return;
  }
  // на iPhone/iPad — встроенный HLS Safari: экономнее для батареи, работают AirPlay и системный плеер
  const nativeHls = !!v.canPlayType('application/vnd.apple.mpegurl');
  if (Hls.isSupported() && !(isIOS && nativeHls)) {
    const h = new Hls({ maxBufferLength: 45, startPosition: startAt > 0 ? startAt : -1, capLevelToPlayerSize: false });
    hls = h;
    h.loadSource(src);
    h.attachMedia(v);
    h.on(Hls.Events.MANIFEST_PARSED, start);
    h.on(Hls.Events.ERROR, (_, d) => {
      if (!d.fatal || hls !== h) return; // ошибка уже заменённого источника — не наша
      if (d.type === Hls.ErrorTypes.NETWORK_ERROR && netRetries++ < 4) setTimeout(() => hls === h && h.startLoad(), 800 * netRetries);
      // декодер: две попытки восстановиться (вторая — со сменой аудиокодека), дальше честная ошибка
      else if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries++ < 2) {
        if (mediaRetries === 2) h.swapAudioCodec();
        h.recoverMediaError();
      } else {
        error.value = 'Не удалось загрузить видео';
        waiting.value = false;
      }
    });
  } else if (nativeHls) {
    onNativeMeta = () => {
      onNativeMeta = null;
      if (startAt > 0) v.currentTime = startAt;
      start();
    };
    v.addEventListener('loadedmetadata', onNativeMeta, { once: true });
    v.src = src;
  } else {
    error.value = 'Браузер не поддерживает воспроизведение HLS';
    waiting.value = false;
  }
  if (startAt > 0 && !sw) {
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
  if (q === props.quality) return;
  const v = video.value;
  qualitySwitch = { paused: !!v && v.paused && !ended.value };
  emit('quality', q);
  setTimeout(() => (qualitySwitch = null), 1500);
}
// Fullscreen API с префиксом webkit — для старых Safari и iPad
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
const exitFs = () => Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen)?.call(document)).catch(() => {});
// на iPhone полноэкранного режима для элементов нет (document.fullscreenEnabled === false)
const elementFsOk = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(wrap.value?.requestFullscreen || wrap.value?.webkitRequestFullscreen);
// iPhone: кнопка «На весь экран» открывает системный плеер (по умолчанию) или плеер YumeFlix с поворотом
const canElementFs = ref(true); // уточняется при монтировании
const fsChoice = computed(() => isTouch && !canElementFs.value);
// ключ v2: прежний выбор сброшен — у всех снова системный плеер по умолчанию
const fsMode = ref(pref('yf_fs_mode2', 'system')); // 'system' | 'custom'
function setFsMode(m) {
  fsMode.value = m;
  savePref('yf_fs_mode2', m);
}
async function toggleFs() {
  if (immersive.value) return exitImmersive();
  if (fsElement()) return exitFs();
  if (elementFsOk()) {
    try {
      const el = wrap.value;
      await (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      if (isTouch) screen.orientation?.lock?.('landscape')?.catch?.(() => {});
      return;
    } catch {}
  }
  // элемент на весь экран нельзя (iPhone)
  if (!isTouch && !isIOS) return;
  if (fsMode.value === 'system' && video.value?.webkitEnterFullscreen) nativePlayer();
  else enterImmersive();
}
function enterImmersive() {
  const v = video.value;
  const wideVideo = !v?.videoWidth || v.videoWidth >= v.videoHeight;
  immersive.value = true;
  // телефон вертикально, видео горизонтальное — сразу поворачиваем (если человек не отключал это раньше)
  rotated.value = portrait.value && wideVideo && pref('yf_rotate', '1') === '1';
  document.documentElement.classList.add('vp-noscroll');
  // подсказка — первые 3 раза, пока не нажмут «Не показывать»
  const shown = Number(pref('yf_pwa_hint', '0'));
  if (inBrowserTab && shown >= 0 && shown < 3) {
    showPwaHint();
    savePref('yf_pwa_hint', String(shown + 1));
  }
  poke();
}
// подсказка сама уходит через 10 с (и по тапу мимо неё), чтобы не мешать смотреть
let hintTimer = null;
function showPwaHint() {
  pwaHint.value = true;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => (pwaHint.value = false), 10_000);
}
function hidePwaHint(forever) {
  clearTimeout(hintTimer);
  pwaHint.value = false;
  if (forever) savePref('yf_pwa_hint', '-1');
}
// запасной вариант: системный плеер iPhone — без панелей, но поворачивается только автоповоротом
// Системный плеер iPhone — единственный способ показать видео на весь экран без чёлки, часов и батареи.
// webkitEnterFullscreen работает, только когда у видео уже есть метаданные, а Safari на iPhone часто
// не грузит видео до запуска. Тогда запускаем воспроизведение без playsinline: iPhone сам открывает его
// в системном плеере (раньше в этом случае открывался наш плеер — с чёлкой).
function setInline(v, on) {
  if (on) { v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); }
  else { v.removeAttribute('playsinline'); v.removeAttribute('webkit-playsinline'); }
}
function nativePlayer() {
  const v = video.value;
  if (!v) return;
  if (immersive.value) exitImmersive();
  if (v.readyState >= 1 && v.webkitEnterFullscreen) {
    try { v.webkitEnterFullscreen(); return; } catch {}
  }
  setInline(v, false);
  const p = v.play();
  if (p?.catch) p.catch(() => setInline(v, true));
  setTimeout(() => { if (!nativeFs.value) setInline(v, true); }, 4000); // не открылся — возвращаем как было
}
// системный плеер iPhone открыт/закрыт
const nativeFs = ref(false);
function onNativeFs(on) {
  nativeFs.value = on;
  // сразу возвращаем playsinline: иначе при выходе из системного плеера iPhone ставит видео на паузу
  if (video.value) setInline(video.value, true);
  if (!on) poke();
}
function exitImmersive() {
  immersive.value = false;
  pwaHint.value = false;
  rotated.value = false;
  locked.value = false;
  sheet.value = false;
  document.documentElement.classList.remove('vp-noscroll');
  poke();
}
function exitExpanded() {
  if (immersive.value) exitImmersive();
  else if (fsElement()) exitFs();
}
function toggleRotate() {
  rotated.value = !rotated.value;
  savePref('yf_rotate', rotated.value ? '1' : '0');
}
function flipRotate() {
  rotDir.value = -rotDir.value;
  savePref('yf_rot_dir', String(rotDir.value));
}
function setFill(on) {
  fill.value = on;
  flash(on ? 'mdi-arrow-expand' : 'mdi-arrow-collapse', on ? 'Заполнить экран' : 'Исходный размер');
}
const showAirplay = () => video.value?.webkitShowPlaybackTargetPicker?.();
// настройки для телефона (шторка снизу или панель внутри плеера)
const psProps = computed(() => ({
  speeds: SPEEDS,
  rate: rate.value,
  qualities: props.qualities,
  quality: props.quality,
  settings: props.settings,
  fill: fill.value,
  canFill: expanded.value,
  canRotate: immersive.value && portrait.value,
  rotated: rotated.value,
  pip: pip.value,
  pipSupported,
  airplay: airplay.value,
  sleep: sleep.value,
  sleepLeft: sleepLeft.value,
  browserTab: inBrowserTab,
  fsChoice: fsChoice.value,
  fsMode: fsMode.value,
}));
const psEvents = {
  rate: (r) => setRate(r),
  quality: (q) => setQuality(q),
  settings: (s) => emit('settings', s),
  fill: (on) => setFill(on),
  rotate: () => toggleRotate(),
  flip: () => flipRotate(),
  pip: () => togglePip(),
  airplay: () => showAirplay(),
  sleep: (m) => setSleep(m),
  // на весь экран — подсказка внутри плеера (поворачивается вместе с ним), иначе — окно с инструкцией
  hint: () => { sheet.value = false; if (expanded.value) showPwaHint(); else installOpen.value = true; },
  // выбрали системный плеер, находясь в своём режиме на весь экран, — сразу переключаемся
  fsmode: (m) => {
    setFsMode(m);
    if (m === 'system' && immersive.value) { sheet.value = false; nativePlayer(); }
  },
};

// блокировка экрана: касания не ставят паузу и не перематывают, пока не нажмёшь «Разблокировать»
let lockTimer = null;
function lockScreen() {
  locked.value = true;
  sheet.value = false;
  menu.value = null;
  lockPoke();
}
function lockPoke() {
  lockHint.value = true;
  clearTimeout(lockTimer);
  lockTimer = setTimeout(() => (lockHint.value = false), 2500);
}
function unlock() {
  locked.value = false;
  lockHint.value = false;
  poke();
}

// таймер сна
let sleepTimer = null;
let sleepTick = null;
function setSleep(m, show = true) {
  clearTimeout(sleepTimer);
  clearInterval(sleepTick);
  sleep.value = m;
  sleepLeft.value = null;
  if (m > 0) {
    const until = Date.now() + m * 60_000;
    const tick = () => (sleepLeft.value = Math.max(1, Math.ceil((until - Date.now()) / 60_000)));
    tick();
    sleepTick = setInterval(tick, 15_000);
    sleepTimer = setTimeout(() => {
      video.value?.pause();
      setSleep(0, false);
      flash('mdi-sleep', 'Таймер сна: пауза');
    }, m * 60_000);
  }
  if (show) flash('mdi-sleep', m === 0 ? 'Таймер выключен' : m === -1 ? 'Пауза в конце серии' : `Пауза через ${m} мин`);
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
  positionState(t, d);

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
  if (inEd && props.settings.autoskipEnding && props.hasNext && !skippedEd && sleep.value !== -1) {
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
  // таймер сна «до конца серии»: дальше не идём
  if (sleep.value === -1) {
    setSleep(0, false);
    flash('mdi-sleep', 'Таймер сна: серия закончилась');
    return;
  }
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
// координаты касания в системе самого плеера: когда он повёрнут на 90°, «вправо по видео» — это вниз (или вверх) по экрану
function localIn(el, e) {
  const r = el.getBoundingClientRect();
  if (!rotActive.value) return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height };
  return rotDir.value > 0
    ? { x: e.clientY - r.top, y: r.right - e.clientX, w: r.height, h: r.width }
    : { x: r.bottom - e.clientY, y: e.clientX - r.left, w: r.height, h: r.width };
}
function timeAt(e) {
  const p = localIn(seekEl.value, e);
  const x = Math.max(0, Math.min(p.w, p.x));
  return { t: (x / p.w) * duration.value, x, w: p.w };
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

// ---------- жесты на телефоне ----------
// свайп влево/вправо — перемотка, удержание — 2×, щипок — заполнить экран, свайп вниз на весь экран — свернуть
const SURFACE_SKIP = '.vp-controls, .vp-overlay, .vp-menu, .v-overlay, .vp-help, .vp-top, .vp-sheet-wrap, .vp-lock, .vp-hint, button';
const touches = new Map(); // pointerId -> {x, y} в координатах плеера
let g = null; // текущий жест: { x, y, w, h, t0, mode }
let pressTimer = null;
let pinch0 = 0;
let rateBefore = 1;
const pinchDist = () => {
  const [a, b] = [...touches.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
};
function onDown(e) {
  if (e.pointerType !== 'touch' || locked.value || e.target.closest(SURFACE_SKIP)) return;
  const p = localIn(wrap.value, e);
  touches.set(e.pointerId, p);
  clearTimeout(pressTimer);
  if (touches.size === 2) {
    if (g?.mode === 'boost') stopBoost();
    g = { mode: 'pinch' };
    pinch0 = pinchDist();
    return;
  }
  if (touches.size > 2) return;
  g = { x: p.x, y: p.y, w: p.w, h: p.h, t0: video.value?.currentTime || 0, mode: null };
  pressTimer = setTimeout(() => {
    if (g && !g.mode && playing.value) startBoost();
  }, 450);
}
function onPMove(e) {
  if (e.pointerType === 'mouse') return poke();
  if (e.pointerType !== 'touch' || !touches.has(e.pointerId)) return;
  const p = localIn(wrap.value, e);
  touches.set(e.pointerId, p);
  if (!g) return;
  if (g.mode === 'pinch') {
    const d = pinchDist();
    if (Math.abs(d - pinch0) > 40) { setFill(d > pinch0); g.mode = 'pinched'; }
    return;
  }
  if (g.mode && g.mode !== 'seek' && g.mode !== 'exit') return;
  const dx = p.x - g.x, dy = p.y - g.y;
  // направление жеста определяем один раз, когда палец сдвинулся на 14px
  if (!g.mode && Math.hypot(dx, dy) > 14) {
    const ax = Math.abs(dx), ay = Math.abs(dy);
    if (ax > ay * 1.3 && duration.value) g.mode = 'seek';
    else if (expanded.value && dy > 0 && ay > ax * 1.3) g.mode = 'exit';
    else g.mode = 'none';
    clearTimeout(pressTimer);
  }
  if (g.mode === 'seek') {
    // на всю ширину — до 3 минут: и точно, и быстро
    const span = Math.min(180, duration.value);
    const t = Math.max(0, Math.min(duration.value - 0.5, g.t0 + (dx / g.w) * span));
    scrub.value = t;
    drag.value = { t, d: t - g.t0 };
  } else if (g.mode === 'exit') g.pull = dy;
}
// true — касание было жестом, а не тапом
function endGesture(e) {
  if (e.pointerType !== 'touch') return false;
  touches.delete(e.pointerId);
  clearTimeout(pressTimer);
  if (!g) return false;
  const mode = g.mode;
  if ((mode === 'pinch' || mode === 'pinched') && touches.size) return true; // второй палец ещё на экране
  const pull = g.pull || 0;
  g = null;
  if (mode === 'boost') stopBoost();
  else if (mode === 'seek') {
    if (scrub.value != null) seekTo(scrub.value, false);
    scrub.value = null;
    drag.value = null;
  } else if (mode === 'exit') {
    if (pull > 90) exitExpanded();
  }
  return !!mode;
}
function onCancel(e) {
  // браузер забрал касание (прокрутка страницы) — всё отменяем
  touches.delete(e.pointerId);
  clearTimeout(pressTimer);
  if (g?.mode === 'boost') stopBoost();
  if (g?.mode === 'seek') { scrub.value = null; drag.value = null; }
  g = null;
}
function startBoost() {
  const v = video.value;
  if (!v) return;
  g.mode = 'boost';
  rateBefore = v.playbackRate;
  boost.value = true;
  v.playbackRate = 2;
}
function stopBoost() {
  boost.value = false;
  if (video.value) video.value.playbackRate = rateBefore;
}
function onUp(e) {
  if (endGesture(e)) return;
  onSurface(e);
}

// ---------- клики и тапы по видео ----------
let lastTap = { t: 0, side: '' };
let streak = null; // серия перемоток двойным тапом: { side, total, until }
let tapTimer = null;
function onSurface(e) {
  if (e.target.closest(SURFACE_SKIP)) return;
  if (menu.value) { menu.value = null; return; } // клик мимо открытого меню только закрывает его
  if (sheet.value) { sheet.value = false; return; }
  if (pwaHint.value) { hidePwaHint(false); return; }
  if (e.pointerType !== 'touch') {
    toggle();
    poke();
    return;
  }
  // тач: одиночный тап — показать/скрыть контролы, двойной слева/справа — перемотка, в центре — пауза
  const p = localIn(wrap.value, e);
  const x = p.x / p.w;
  const side = x < 0.35 ? 'left' : x > 0.65 ? 'right' : 'center';
  const now = Date.now();
  const jump = (n) => {
    seekTo((video.value?.currentTime || 0) + (side === 'right' ? 10 : -10), false);
    streak = { side, total: n, until: now + 700 };
    ripple.value = { side, text: `${side === 'right' ? '+' : '−'}${n * 10} с`, k: now };
    clearTimeout(rippleTimer);
    rippleTimer = setTimeout(() => (ripple.value = null), 700);
  };
  // после двойного тапа каждый следующий тап с той же стороны добавляет ещё 10 секунд
  if (streak && now < streak.until && streak.side === side && side !== 'center') {
    clearTimeout(tapTimer);
    jump(streak.total + 1);
    return;
  }
  if (now - lastTap.t < 300 && lastTap.side === side) {
    clearTimeout(tapTimer);
    lastTap = { t: 0, side: '' };
    if (side === 'center') toggle();
    else jump(1);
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
  else if (k === 'Escape') { menu.value = null; help.value = false; sheet.value = false; if (immersive.value) exitImmersive(); }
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
    // перемотка ползунком на экране блокировки / в пункте управления iPhone
    try { ms.setActionHandler('seekto', (d) => d.seekTime != null && seekTo(d.seekTime, false)); } catch {}
  } catch {}
}
// позиция для экрана блокировки и пункта управления (не чаще раза в секунду)
let lastPos = 0;
function positionState(t, d) {
  const ms = 'mediaSession' in navigator ? navigator.mediaSession : null;
  if (!ms?.setPositionState || !d || !isFinite(d) || Date.now() - lastPos < 1000) return;
  lastPos = Date.now();
  try { ms.setPositionState({ duration: d, position: Math.min(t, d), playbackRate: video.value?.playbackRate || 1 }); } catch {}
}
watch(() => [props.subtitle, props.hasNext, props.hasPrev], mediaSession);

// ---------- жизненный цикл ----------
const onFs = () => {
  fullscreen.value = !!wrap.value && fsElement() === wrap.value;
  if (!fullscreen.value) { try { screen.orientation?.unlock?.(); } catch {} }
};
const portraitMq = typeof window !== 'undefined' ? window.matchMedia('(orientation: portrait)') : null;
const onOrient = (e) => (portrait.value = e.matches);
const onAirplay = (e) => (airplay.value = e.availability === 'available');
function onVideoError() {
  // у встроенного HLS (iPhone) ошибки приходят только сюда
  if (hls || !props.src) return;
  error.value = 'Не удалось загрузить видео';
  waiting.value = false;
}

// только для автотестов в режиме разработки (в сборку не попадает)
if (import.meta.env.DEV && typeof window !== 'undefined') {
  window.__vp = { touches, gesture: () => g, menu, sheet, pwaHint, immersive, locked };
}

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
  document.addEventListener('webkitfullscreenchange', onFs);
  canElementFs.value = elementFsOk();
  portraitMq?.addEventListener?.('change', onOrient);
  if (window.WebKitPlaybackTargetAvailabilityEvent) v.addEventListener('webkitplaybacktargetavailabilitychanged', onAirplay);
  mediaSession();
  poke();
});
onBeforeUnmount(() => {
  [cdTimer, idleTimer, osdTimer, rippleTimer, resumeTimer, tapTimer, volTimer, pressTimer, lockTimer, sleepTimer, sleepTick, hintTimer].forEach((t) => { clearTimeout(t); clearInterval(t); });
  portraitMq?.removeEventListener?.('change', onOrient);
  document.documentElement.classList.remove('vp-noscroll');
  document.removeEventListener('keydown', onKey);
  document.removeEventListener('keyup', onKeyUp);
  document.removeEventListener('fullscreenchange', onFs);
  document.removeEventListener('webkitfullscreenchange', onFs);
  if (fsElement()) exitFs();
  if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
  hls?.destroy();
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
});
</script>

<template>
  <div
    ref="wrap"
    class="vp"
    :class="{
      'vp--hide': !controlsShown,
      'vp--fs': fullscreen,
      'vp--paused': !playing,
      'vp--immersive': immersive,
      'vp--rot': rotActive,
      'vp--rot-ccw': rotActive && rotDir < 0,
      'vp--fill': fill,
      'vp--touch': isTouch,
    }"
    tabindex="-1"
    @pointerdown="onDown"
    @pointermove="onPMove"
    @pointerup="onUp"
    @pointercancel="onCancel"
    @contextmenu="isTouch && $event.preventDefault()"
    @dblclick="onDbl"
    @mousedown="noFocus"
    @mouseleave="playing && (idle = true)"
  >
    <video
      ref="video"
      playsinline
      webkit-playsinline
      x-webkit-airplay="allow"
      preload="auto"
      :poster="poster"
      @error="onVideoError"
      @webkitbeginfullscreen="onNativeFs(true)"
      @webkitendfullscreen="onNativeFs(false)"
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
      @ratechange="!boost && (rate = video.playbackRate)"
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
    <!-- удержание пальцем: ускорение -->
    <transition name="vp-osd">
      <div v-if="boost" class="vp-boost"><v-icon size="20">mdi-fast-forward</v-icon>2×</div>
    </transition>
    <!-- перемотка свайпом -->
    <div v-if="drag" class="vp-osd vp-drag">
      <span class="vp-drag-d">{{ drag.d >= 0 ? '+' : '−' }}{{ fmtTime(Math.abs(drag.d)) }}</span>
      <span>{{ fmtTime(drag.t) }} <span class="muted">/ {{ fmtTime(duration) }}</span></span>
    </div>
    <!-- iPhone в браузере: как убрать панели -->
    <transition name="vp-osd">
      <div v-if="pwaHint" class="vp-hint" @pointerup.stop @dblclick.stop>
        <div class="vp-hint-title"><v-icon size="20">mdi-cellphone-arrow-down</v-icon>Панели браузера мешают?</div>
        <div class="vp-hint-text">
          iPhone не даёт сайтам их скрывать. Добавьте YumeFlix на экран «Домой»: <b>Поделиться</b> → <b>На экран «Домой»</b> — и смотрите на весь экран.
        </div>
        <div class="vp-hint-actions">
          <button class="vp-chip on" @click.stop="hidePwaHint(false)">Понятно</button>
          <button class="vp-chip" @click.stop="hidePwaHint(true)">Не показывать</button>
        </div>
      </div>
    </transition>
    <!-- блокировка экрана -->
    <div v-if="locked" class="vp-lock" @pointerup.stop="lockPoke" @dblclick.stop>
      <transition name="vp-osd">
        <button v-if="lockHint" class="vp-unlock" @click.stop="unlock"><v-icon size="22">mdi-lock-open-variant-outline</v-icon>Разблокировать</button>
      </transition>
    </div>

    <!-- ошибка -->
    <div v-if="error" class="vp-error">
      <v-icon size="48" class="mb-3">mdi-video-off-outline</v-icon>
      <div class="text-h6 font-weight-bold mb-1">{{ error }}</div>
      <div class="muted mb-4">Проверьте соединение или выберите другое качество</div>
      <div class="d-flex ga-2 justify-center flex-wrap">
        <v-btn color="primary" prepend-icon="mdi-refresh" @click.stop="retry">Повторить</v-btn>
        <v-btn v-for="q in qualities.filter((x) => x !== quality)" :key="q" variant="tonal" @click.stop="setQuality(q)">{{ q }}p</v-btn>
        <!-- экран ошибки закрывает кнопки плеера — на весь экран без этого не выйти (на телефоне нет Escape) -->
        <v-btn v-if="expanded" variant="tonal" prepend-icon="mdi-fullscreen-exit" @click.stop="exitExpanded">Свернуть</v-btn>
      </div>
    </div>

    <!-- верхняя полоса (на весь экран): свернуть, название, повернуть, заблокировать -->
    <div class="vp-top">
      <button v-if="immersive" class="vp-btn vp-top-btn" aria-label="Свернуть" @click.stop="exitImmersive"><v-icon size="28">mdi-chevron-down</v-icon></button>
      <div class="vp-top-text">
        <div class="vp-top-title ellipsis">{{ title }}</div>
        <div class="vp-top-sub ellipsis">{{ subtitle }}</div>
      </div>
      <button v-if="immersive && portrait" class="vp-btn vp-top-btn" :class="{ on: rotated }" :aria-label="rotated ? 'Не поворачивать' : 'Повернуть'" @click.stop="toggleRotate">
        <v-icon>mdi-phone-rotate-landscape</v-icon>
      </button>
      <button v-if="isTouch && expanded" class="vp-btn vp-top-btn" aria-label="Заблокировать экран" @click.stop="lockScreen"><v-icon>mdi-lock-outline</v-icon></button>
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
        <!-- у краёв подсказку не даём вылезти за плеер -->
        <div v-if="hover" class="vp-tip" :style="{ left: Math.max(34, Math.min(hover.w - 34, hover.x)) + 'px' }">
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

        <!-- нажатие — прошло / осталось -->
        <button class="vp-time" :aria-label="remain ? 'Показать прошедшее время' : 'Показать оставшееся время'" @click="toggleRemain">
          <template v-if="remain">−{{ fmtTime(Math.max(0, duration - shownTime)) }}</template><template v-else>{{ fmtTime(shownTime) }}</template>
          <span>/ {{ fmtTime(duration) }}</span>
        </button>
        <div class="flex-grow-1" />

        <button v-if="opening?.stop && time < opening.stop" class="vp-chip d-none d-md-inline-flex" title="Пропустить опенинг (S)" @click="skipOpening">
          <v-icon size="16">mdi-skip-forward</v-icon> Опенинг
        </button>

        <!-- скорость (на телефоне — в настройках) -->
        <v-menu v-if="!isTouch" :model-value="menu === 'speed'" :attach="menuAttach" location="top end" offset="10" @update:model-value="(v) => (menu = v ? 'speed' : null)">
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
        <v-menu v-if="qualities.length > 1 && !(isTouch && expanded)" :model-value="menu === 'quality'" :attach="menuAttach" location="top end" offset="10" @update:model-value="(v) => (menu = v ? 'quality' : null)">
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

        <!-- настройки: на компьютере — меню, на телефоне — шторка/панель с PlayerSettings -->
        <button v-if="isTouch" class="vp-btn" :class="{ on: sheet }" aria-label="Настройки" @click.stop="sheet = !sheet; menu = null">
          <v-icon>mdi-cog-outline</v-icon><i v-if="sleep" class="vp-dot" />
        </button>
        <v-menu v-else :model-value="menu === 'settings'" :attach="menuAttach" location="top end" offset="10" :close-on-content-click="false" @update:model-value="(v) => (menu = v ? 'settings' : null)">
          <template #activator="{ props: act }">
            <button v-bind="act" class="vp-btn" title="Настройки" aria-label="Настройки"><v-icon>mdi-cog-outline</v-icon></button>
          </template>
          <div class="vp-menu vp-menu-wide">
            <!-- в узком окне кнопки скорости в полосе нет — скорость здесь -->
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
        <button class="vp-btn" :title="expanded ? 'Свернуть (F)' : 'На весь экран (F)'" :aria-label="expanded ? 'Свернуть' : 'На весь экран'" @click="toggleFs">
          <v-icon>{{ expanded ? 'mdi-fullscreen-exit' : 'mdi-fullscreen' }}</v-icon>
        </button>
      </div>
    </div>

    <!-- настройки на телефоне: на весь экран — панелью внутри плеера (поворачивается вместе с ним), иначе — шторкой снизу -->
    <transition name="vp-sheet">
      <div v-if="sheet && expanded" class="vp-sheet-wrap" @pointerup.stop @dblclick.stop @click.self="sheet = false">
        <div class="vp-sheet">
          <div class="vp-sheet-head">
            <b>Настройки</b>
            <button class="vp-btn" aria-label="Закрыть" @click.stop="sheet = false"><v-icon>mdi-close</v-icon></button>
          </div>
          <PlayerSettings v-bind="psProps" v-on="psEvents" />
        </div>
      </div>
    </transition>
    <v-bottom-sheet v-if="isTouch" :model-value="sheet && !expanded" max-width="560" @update:model-value="(v) => (sheet = v)">
      <v-card color="surface" class="vp-bsheet">
        <div class="vp-sheet-head">
          <b>Настройки плеера</b>
          <button class="vp-btn" aria-label="Закрыть" @click="sheet = false"><v-icon>mdi-close</v-icon></button>
        </div>
        <PlayerSettings v-bind="psProps" v-on="psEvents" />
      </v-card>
    </v-bottom-sheet>
  </div>
</template>
