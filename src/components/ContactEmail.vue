<script setup lang="ts">
import { Copy } from '@lucide/vue';
import { computed, onMounted, ref } from 'vue';
import { legalContact } from '../legal-contact';

const mounted = ref(false);
const copyMessage = ref('');
const email = computed(() => {
  const { localPart, domain } = legalContact.email;
  return localPart && domain ? `${localPart}@${domain}` : '';
});

onMounted(() => {
  mounted.value = true;
});

async function copyEmail() {
  copyMessage.value = '';
  if (!navigator.clipboard?.writeText) {
    copyMessage.value = 'Kopieren nicht möglich. Bitte die E-Mail-Adresse manuell kopieren.';
    return;
  }
  try {
    await navigator.clipboard.writeText(email.value);
    copyMessage.value = 'E-Mail-Adresse kopiert.';
  } catch {
    copyMessage.value = 'Kopieren nicht möglich. Bitte die E-Mail-Adresse manuell kopieren.';
  }
}
</script>

<template>
  <template v-if="mounted && email">
    <a :href="`mailto:${email}`">{{ email }}</a>
    <button class="copy-email" type="button" aria-label="E-Mail-Adresse kopieren" title="E-Mail-Adresse kopieren" @click="copyEmail">
      <Copy :size="16" aria-hidden="true" />
    </button>
    <span v-if="copyMessage" class="copy-email-status" role="status">{{ copyMessage }}</span>
  </template>
  <span v-else-if="email">{{ legalContact.email.localPart }} [at] {{ legalContact.email.domain }}</span>
  <span v-else>[E-Mail-Adresse]</span>
</template>
