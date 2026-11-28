<template>
  <v-bottom-navigation grow color="primary" bg-color="surface" height="62" style="border-top: 1px solid var(--line)">
    <v-btn to="/" exact><v-icon>mdi-home-variant</v-icon><span>Главная</span></v-btn>
    <v-btn to="/catalog"><v-icon>mdi-view-grid</v-icon><span>Каталог</span></v-btn>
    <v-btn to="/top"><v-icon>mdi-trophy</v-icon><span>Топ</span></v-btn>
    <v-btn to="/schedule"><v-icon>mdi-calendar-clock</v-icon><span>Расписание</span></v-btn>
    <v-btn to="/me"><v-icon>mdi-account-circle</v-icon><span>Профиль</span></v-btn>
  </v-bottom-navigation>
</template>
