// Переключение вкладок без прыжков страницы.
// Панель вкладок прилипает под шапкой (класс .tabs-sticky), у содержимого — минимальная высота (.tab-body),
// поэтому короткая вкладка не «обрезает» прокрутку. Если человек пролистал длинную вкладку и переключился,
// новая открывается с начала — прямо под панелью вкладок, а не в самом верху страницы.
// anchor — пустой элемент прямо перед панелью вкладок (у прилипшей панели координата уже не «настоящая»).
export function keepTabsInView(anchor) {
  if (!anchor || typeof window === 'undefined') return;
  const main = document.querySelector('.v-main');
  const header = main ? parseFloat(getComputedStyle(main).getPropertyValue('--v-layout-top')) || 0 : 0;
  const top = Math.max(0, Math.round(anchor.getBoundingClientRect().top + window.scrollY - header));
  if (window.scrollY > top + 1) window.scrollTo({ top, left: 0, behavior: 'instant' });
}
