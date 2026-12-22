<script setup lang="ts">
import type { Location, Transit } from '../../types';
import CarnivalCard from './highlights/CarnivalCard.vue';
import CologneTagCard from './highlights/CologneTagCard.vue';
import EventsCard from './highlights/EventsCard.vue';
import ReportCard from './highlights/ReportCard.vue';
import TransitDeparturesCard from './highlights/TransitDeparturesCard.vue';
import TransitStatusCard from './highlights/TransitStatusCard.vue';

defineProps<{
  now: Date;
  location: Location | null;
  transit: Transit | null;
  transitError: string;
  transitLoading: boolean;
}>();
defineEmits<{ 'refresh-transit': [] }>();
</script>

<template>
  <section id="termine" class="veedel-highlights" aria-labelledby="veedel-highlights-title">
    <div class="section-heading">
      <div>
        <div class="eyebrow"><span class="eyebrow-line"></span> IN KÖLN</div>
        <h2 id="veedel-highlights-title">Termine und Hinweise<span class="red-dot">.</span></h2>
        <p>Termine, Meldungen und aktuelle Hinweise für Köln.</p>
      </div>
    </div>

    <div class="veedel-highlights-grid">
      <CologneTagCard :now="now" />
      <CarnivalCard :now="now" :location="location" />
      <EventsCard :now="now" :location="location" />
      <ReportCard />
      <TransitStatusCard />
      <TransitDeparturesCard
        :location="location"
        :transit="transit"
        :transit-error="transitError"
        :transit-loading="transitLoading"
        @refresh-transit="$emit('refresh-transit')"
      />
    </div>
  </section>
</template>
