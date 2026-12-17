<script setup lang="ts">
import { MapPin, Menu, Moon, Sun, X } from '@lucide/vue';
import BrandName from './BrandName.vue';
import type { Location } from '../types';
import { locationDisplayLabel } from '../utils/location';

defineProps<{
  location: Location | null;
  isDark: boolean;
  mobileMenuOpen: boolean;
  activeNavigationSection: 'ueberblick' | 'termine' | 'umgebung' | null;
}>();

const emit = defineEmits<{
  openLocation: [];
  toggleTheme: [];
  toggleMenu: [];
  navigate: [section: 'ueberblick' | 'termine' | 'umgebung'];
}>();
</script>

<template>
  <header class="site-header">
    <a class="brand" href="#" aria-label="veedels.wächter Startseite">
      <BrandName />
    </a>
    <nav
      id="main-navigation"
      class="desktop-nav"
      aria-label="Hauptnavigation"
      :class="{ 'mobile-menu-open': mobileMenuOpen }"
    >
      <a
        href="#ueberblick"
        :class="{ 'nav-active': activeNavigationSection === 'ueberblick' }"
        @click="emit('navigate', 'ueberblick')"
        >Überblick</a
      >
      <a
        href="#termine"
        :class="{ 'nav-active': activeNavigationSection === 'termine' }"
        @click="emit('navigate', 'termine')"
        >Termine</a
      >
      <a
        href="#umgebung"
        :class="{ 'nav-active': activeNavigationSection === 'umgebung' }"
        @click="emit('navigate', 'umgebung')"
        >Umgebung</a
      >
    </nav>
    <div class="header-actions">
      <button
        class="header-location"
        type="button"
        :aria-label="location?.label ? `Standort ändern: ${locationDisplayLabel(location)}` : 'Standort wählen'"
        @click="emit('openLocation')"
      >
        <MapPin :size="16" /><span>{{ location ? locationDisplayLabel(location) : 'Standort wählen' }}</span
        ><span class="edit-label">Ändern</span>
      </button>
      <button
        class="icon-button theme-button"
        type="button"
        :aria-label="isDark ? 'Helles Design aktivieren' : 'Dunkles Design aktivieren'"
        @click="emit('toggleTheme')"
      >
        <Sun v-if="isDark" :size="19" /><Moon v-else :size="19" />
      </button>
      <button
        class="icon-button menu-button"
        type="button"
        aria-controls="main-navigation"
        :aria-label="mobileMenuOpen ? 'Menü schließen' : 'Menü öffnen'"
        :aria-expanded="mobileMenuOpen"
        @click="emit('toggleMenu')"
      >
        <X v-if="mobileMenuOpen" :size="19" /><Menu v-else :size="19" />
      </button>
    </div>
  </header>
</template>
