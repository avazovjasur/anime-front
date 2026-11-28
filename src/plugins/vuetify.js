import { createVuetify } from 'vuetify';
import { aliases, mdi } from 'vuetify/iconsets/mdi';
import { ru } from 'vuetify/locale';

export default createVuetify({
  locale: { locale: 'ru', messages: { ru } },
  icons: { defaultSet: 'mdi', aliases, sets: { mdi } },
  theme: {
    defaultTheme: 'yumeflix',
    themes: {
      yumeflix: {
        dark: true,
        colors: {
          background: '#0d0e12',
          surface: '#15171d',
          'surface-bright': '#262a34',
          'surface-variant': '#1e2129',
          'on-surface-variant': '#c9cdd6',
          primary: '#8B7CFF', // цвет бренда YumeFlix
          'on-primary': '#FFFFFF', // иначе Vuetify по контрасту может выбрать чёрный текст на кнопках
          secondary: '#B8AEFF',
          'on-secondary': '#14112B',
          success: '#3ddc97',
          warning: '#ffc857',
          error: '#ff5370',
          info: '#5cc8ff',
        },
      },
    },
  },
  defaults: {
    VBtn: { rounded: 'lg', class: 'text-none font-weight-bold', ripple: true },
    VChip: { rounded: 'lg' },
    VCard: { rounded: 'lg' },
    VTextField: { variant: 'solo-filled', flat: true, rounded: 'lg', density: 'comfortable', hideDetails: 'auto' },
    VSelect: { variant: 'solo-filled', flat: true, rounded: 'lg', density: 'comfortable', hideDetails: true },
    VAutocomplete: { variant: 'solo-filled', flat: true, rounded: 'lg', density: 'comfortable', hideDetails: true },
    VTabs: { color: 'primary', sliderColor: 'primary' },
    VTab: { class: 'text-none font-weight-bold' },
    VSwitch: { color: 'primary', inset: true, hideDetails: true },
    VDialog: { maxWidth: 440 },
    VTooltip: { location: 'top' },
  },
});
