<script setup lang="ts">
import { ArrowUpRight, CalendarDays, MessageSquareText, PartyPopper, Ticket, TrainFront } from '@lucide/vue';
import { computed } from 'vue';
import type { Location } from '../../types';
import { veedelEvents } from '../../data/veedel-events';
import { carnivalInfo, daysUntilCologneDate, nextCologneTag } from '../../utils/cologne-events';
import { neighborhoodsForLocation, upcomingVeedelEventsForLocation, veedelEventsForLocation } from '../../utils/veedel-events';

const props = defineProps<{ now: Date; location: Location | null }>();

const cologneTag = computed(() => {
  const date = nextCologneTag(props.now);
  return { date, daysRemaining: daysUntilCologneDate(date, props.now) };
});
const carnival = computed(() => carnivalInfo(props.now));
const carnivalNeighborhoods = computed(() => neighborhoodsForLocation(props.location));
const localCarnivalEvents = computed(() =>
  veedelEventsForLocation(veedelEvents, props.location).filter((event) => event.type === 'carnival-procession')
);
const upcomingLocalEvents = computed(() => upcomingVeedelEventsForLocation(veedelEvents, props.location, props.now));
const formattedDate = (date: Date) =>
  new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(date);
const weekday = (date: Date) => new Intl.DateTimeFormat('de-DE', { weekday: 'long', timeZone: 'Europe/Berlin' }).format(date);
const formattedEventDate = (date: string) =>
  new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' }).format(
    new Date(`${date}T12:00:00+01:00`)
  );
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
      <article class="veedel-highlight">
        <div class="card-top">
          <span class="veedel-highlight-icon cologne-tag-icon"><CalendarDays :size="19" /></span>
          <h3>KölnTag</h3>
        </div>
        <strong class="veedel-highlight-stat">
          {{ cologneTag.daysRemaining === 0 ? 'Heute' : `In ${cologneTag.daysRemaining} Tagen` }}
        </strong>
        <p>{{ formattedDate(cologneTag.date) }} · Freier Eintritt in die Sonderausstellungen und Ständigen Sammlungen der städtischen Museen für alle Kölner*innen.</p>
        <a
          class="card-link"
          href="https://www.museen.koeln/besuchen/programm/koelntag"
          target="_blank"
          rel="noopener noreferrer"
          >KölnTag-Programm <ArrowUpRight :size="15" class="external-link-icon"
        /></a>
      </article>

      <article class="veedel-highlight">
        <div class="card-top">
          <span class="veedel-highlight-icon carnival-icon"><PartyPopper :size="19" /></span>
          <h3>Karneval</h3>
        </div>
        <strong class="veedel-highlight-stat" v-if="carnival.phase === 'before'">
          Noch {{ carnival.daysRemaining }} Tage bis Weiberfastnacht
        </strong>
        <strong class="veedel-highlight-stat" v-else-if="carnival.phase === 'during'">Karneval läuft</strong>
        <strong class="veedel-highlight-stat" v-else-if="carnival.daysRemaining === 0">Heute ist der 11.11.</strong>
        <strong class="veedel-highlight-stat" v-else>Noch {{ carnival.daysRemaining }} Tage bis zum 11.11.</strong>
        <p v-if="carnival.phase === 'during'">
          Heute ist {{ weekday(props.now) }} · noch {{ carnival.daysUntilAshWednesday }} Tage bis Aschermittwoch.
        </p>
        <p v-else-if="carnival.phase === 'before'">Weiberfastnacht am {{ formattedDate(carnival.date) }}.</p>
        <p v-else>{{ carnival.daysRemaining === 0 ? 'Alaaf!' : `Am ${formattedDate(carnival.date)}.` }}</p>
        <strong class="veedel-event-heading">Karnevalszüge im Veedel</strong>
        <template v-if="location">
          <p v-if="carnivalNeighborhoods.length">
            Berücksichtigt: {{ carnivalNeighborhoods.join(' und ') }}.
          </p>
          <p v-else>Für deine Adresse ist noch kein Veedel hinterlegt.</p>
          <ul v-if="localCarnivalEvents.length" class="veedel-event-list">
            <li v-for="event in localCarnivalEvents" :key="event.id">
              <strong>{{ event.title }}</strong>
              <span>{{ formattedEventDate(event.date) }}<template v-if="event.time"> · {{ event.time }}</template></span>
              <div class="veedel-event-sources">
                <a :href="event.sourceUrl" target="_blank" rel="noopener noreferrer">
                  {{ event.sourceName }} <ArrowUpRight :size="14" class="external-link-icon" />
                </a>
                <a v-if="event.routeSourceUrl" :href="event.routeSourceUrl" target="_blank" rel="noopener noreferrer">
                  Zugweg <ArrowUpRight :size="14" class="external-link-icon" />
                </a>
              </div>
            </li>
          </ul>
          <p v-else>Für diese Veedel sind noch keine bestätigten Zugtermine eingetragen.</p>
        </template>
        <p v-else>Wähle deinen Standort, damit Termine für dein Veedel angezeigt werden können.</p>
        <a
          class="card-link"
          href="https://www.stadt-koeln.de/leben-in-koeln/freizeit-natur-sport/karneval/termine-der-karnevalssession"
          target="_blank"
          rel="noopener noreferrer"
          >Session-Termine der Stadt Köln <ArrowUpRight :size="15" class="external-link-icon"
        /></a>
      </article>

      <article class="veedel-highlight">
        <div class="card-top">
          <span class="veedel-highlight-icon events-icon"><Ticket :size="19" /></span>
          <h3>Veranstaltungen</h3>
        </div>
        <p v-if="location">Die nächsten Straßen- und Veedelsveranstaltungen in deiner Umgebung:</p>
        <p v-else>Wähle deinen Standort, damit lokale Veranstaltungen angezeigt werden können.</p>
        <ul v-if="upcomingLocalEvents.length" class="veedel-event-list">
          <li v-for="event in upcomingLocalEvents" :key="event.id">
            <strong>{{ event.title }}</strong>
            <span>{{ formattedEventDate(event.date) }}<template v-if="event.time"> · {{ event.time }}</template></span>
            <a :href="event.sourceUrl" target="_blank" rel="noopener noreferrer">
              {{ event.sourceName }} <ArrowUpRight :size="14" class="external-link-icon" />
            </a>
          </li>
        </ul>
        <p v-else-if="location" class="veedel-event-empty-state" role="status">
          Für deine Umgebung sind noch keine kommenden Veranstaltungen eingetragen.
        </p>
        <a
          class="card-link"
          href="https://www.koeln.de/veranstaltungen/"
          target="_blank"
          rel="noopener noreferrer"
          >Weitere Veranstaltungen entdecken <ArrowUpRight :size="15" class="external-link-icon"
        /></a>
      </article>

      <article class="veedel-highlight">
        <div class="card-top">
          <span class="veedel-highlight-icon report-icon"><MessageSquareText :size="19" /></span>
          <h3>Etwas melden</h3>
        </div>
        <p>Schäden, Verschmutzung oder andere Anliegen direkt an die Stadt Köln melden.</p>
        <a
          class="card-link"
          href="https://sags-uns.stadt-koeln.de/report"
          target="_blank"
          rel="noopener noreferrer"
          >Anliegen melden <ArrowUpRight :size="15" class="external-link-icon"
        /></a>
      </article>

      <article class="veedel-highlight">
        <div class="card-top">
          <span class="veedel-highlight-icon transit-icon"><TrainFront :size="19" /></span>
          <h3>Störungen &amp; Baustellen</h3>
        </div>
        <p>Aktuelle KVB-Störungen und geplante Baustellen direkt beim Verkehrsunternehmen prüfen.</p>
        <div class="veedel-highlight-links">
          <a
            href="https://www.kvb.koeln/fahrtinfo/betriebslage/bahn/"
            target="_blank"
            rel="noopener noreferrer"
            >Bahn <ArrowUpRight :size="14" class="external-link-icon"
          /></a>
          <a
            href="https://www.kvb.koeln/fahrtinfo/betriebslage/bus/"
            target="_blank"
            rel="noopener noreferrer"
            >Bus <ArrowUpRight :size="14" class="external-link-icon"
          /></a>
          <a
            href="https://www.kvb.koeln/fahrtinfo/baustellen/index.html"
            target="_blank"
            rel="noopener noreferrer"
            >Baustellen <ArrowUpRight :size="14" class="external-link-icon"
          /></a>
        </div>
      </article>
    </div>
  </section>
</template>
