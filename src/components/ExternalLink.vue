<script setup lang="ts">
import { ArrowUpRight } from '@lucide/vue'

defineProps<{ href: string }>()
</script>

<template>
  <a :href="href" target="_blank" rel="noopener noreferrer"><slot /> <ArrowUpRight :size="12" class="external-link-icon" aria-hidden="true" /></a>
</template>
