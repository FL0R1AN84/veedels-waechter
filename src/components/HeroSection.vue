<script setup lang="ts">
import { ArrowRight, MapPin } from '@lucide/vue';

defineProps<{ hasLocation: boolean }>();
const emit = defineEmits<{ openLocation: [] }>();
</script>

<template>
  <section id="dashboard" class="hero">
    <div class="hero-copy">
      <div class="eyebrow"><span class="eyebrow-line"></span> DEIN ALLTAG. DEIN KÖLN.</div>
      <h1>Alles, was dein<br /><em>Veedel</em> bewegt<span class="red-dot">.</span></h1>
      <p>Von der Wetterlage bis zur nächsten Müllabfuhr: Das Wichtigste aus deinem Veedel, auf einen Blick.</p>
      <button class="primary-button" type="button" @click="emit('openLocation')">
        <MapPin :size="17" /> {{ hasLocation ? 'Standort ändern' : 'Mein Veedel entdecken' }} <ArrowRight :size="17" />
      </button>
    </div>
    <div class="hero-art" aria-hidden="true">
      <div class="hero-sun"></div>
      <div class="hero-orbit orbit-one"></div>
      <div class="hero-orbit orbit-two"></div>
      <div class="hero-card">
        <span class="mini-pin"><MapPin :size="19" /></span
        ><span><small>Home es</small><strong>wo d'r Dom es</strong></span>
      </div>
      <svg
        class="skyline"
        viewBox="40 168 680 290"
        fill="none"
        stroke="currentColor"
        stroke-width="3"
        stroke-linecap="round"
        stroke-linejoin="round"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M46 452V436L64 416H100V401H104V313L112 296L120 313V331L142 245L164 331V313L172 296L180 313V400H184V425L190 429L199 416H242L247 404L266 430H290L292 381L296 349L298 318L305 271L308 284L323 183L339 284L344 271L351 319L352 351H360L361 319L368 271L372 284L387 183L402 284L407 271L414 319L416 351H449V340L450 336L452 351L456 375L460 355L465 405L469 382L474 448C495 419 525 415 556 437V348H552Q547 348 546 342L544 334L550 332V328H557L560 274L563 328H570V332L577 334L575 342Q574 348 566 348V443C603 405 650 386 713 398V452H46Z"
        />
        <path d="M142 245V240M139 243H145M323 183V174M319 179H327M387 183V177M383 181H391" />
        <path
          d="M574 450Q630 394 713 419M574 450H713M591 439V450M603 431V450M615 424V450M628 419V450M640 416V450M653 414V450M666 413V450M680 414V450M694 416V450M707 418V450"
        />
      </svg>
      <span class="art-caption">JEFÖHL VUN HEIMAT ♡</span>
    </div>
  </section>
</template>
