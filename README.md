# YumeFlix — фронтенд

**https://yumeflix.uz** — аниме онлайн с русской озвучкой.

Это клиентская часть сайта: Vue 3, Vite, Vuetify 3 (Material Design), Pinia, vue-router, hls.js.
Данные приходят из бэкенда YumeFlix по `/api`. Бэкенд проксирует AniLibria API и хранит аккаунты, историю и избранное.

## Запуск

Нужен Node.js 18 или новее и запущенный бэкенд YumeFlix (по умолчанию `http://localhost:3000`).

```bash
npm install
cp .env.example .env   # если бэкенд не на localhost:3000, поменяйте API_URL
npm run dev            # http://localhost:5173, запросы /api уходят на бэкенд
npm run build          # сборка в dist/
npm run preview        # проверить сборку локально
```

## Продакшен: Vercel + бэкенд на Railway

Фронтенд хостится на Vercel, а запросы `/api/*` Vercel проксирует на бэкенд в Railway (см. [vercel.json](vercel.json)).
Для браузера сайт и API живут на одном домене `yumeflix.uz`, поэтому cookie, вход и OAuth работают без CORS.

1. На vercel.com выберите **Add New → Project**, импортируйте этот репозиторий и нажмите **Deploy**. Настройки Vite Vercel определит сам.
2. Откройте **Settings → Domains** и добавьте `yumeflix.uz` и `www.yumeflix.uz`, у www включите редирект на основной домен.
   У регистратора домена пропишите DNS-записи, которые покажет Vercel (A-запись для `yumeflix.uz` и CNAME для `www`).
3. На бэкенде в Railway задайте `PUBLIC_URL=https://yumeflix.uz` и `TRUST_PROXY=1`.

## Другие способы

`npm run build` создаёт статические файлы в `dist/`. Их можно раздавать двумя способами:

- **через бэкенд YumeFlix:** он отдаёт `dist/` сам и обрабатывает обновление страницы на любом адресе (SPA fallback);
- **через nginx или CDN:** проксируйте `/api/` на бэкенд, а все остальные пути отдавайте как `index.html`.

```nginx
location /api/ { proxy_pass http://127.0.0.1:3000; proxy_set_header Host $host; proxy_set_header X-Forwarded-Proto $scheme; }
location /      { root /var/www/yumeflix/dist; try_files $uri /index.html; }
```

## Структура

```
src/
  main.js, App.vue, router.js, api.js, utils.js
  plugins/vuetify.js     тема (цвет бренда #8B7CFF), настройки компонентов по умолчанию
  stores/user.js         аккаунт, вход/выход, настройки, избранное, 18+
  composables/toast.js   очередь уведомлений
  components/            AppHeader, BrandMark, SearchBox, AnimeCard, HeroSlider, MediaRail,
                         VideoPlayer, EpisodeBrowser, CatalogFilters, GenreSelect, YearRange,
                         AuthDialog, AccountSecurity, ProviderButtons, UserAvatar, …
  views/                 Home, Catalog, Top, Anime, Watch, Schedule, Me (профиль), NotFound
  assets/                main.css (общие стили), pages.css (страницы и плеер)
public/                  favicon, иконки, превью для соцсетей, site.webmanifest
```
