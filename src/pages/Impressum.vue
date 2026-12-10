<script setup lang="ts">
import LegalLayout from '../components/LegalLayout.vue';
import ContactEmail from '../components/ContactEmail.vue';
import { legalContact } from '../legal-contact';
</script>

<template>
  <LegalLayout active="impressum">
      <h1>Impressum</h1>
      <h2>Angaben zum Anbieter</h2>
      <p>{{ legalContact.name }}<br />{{ legalContact.street }}<br />{{ legalContact.city }}</p>
      <h2>Kontakt</h2>
      <p>E-Mail: <ContactEmail /></p>
      <h2>Datenquellen</h2>
      <p>Informationen zu den verwendeten Datenquellen und deren Anbietern finden Sie in der <a href="/datenschutz/" rel="nofollow">Datenschutzerklärung</a>.</p>
  </LegalLayout>
</template>
