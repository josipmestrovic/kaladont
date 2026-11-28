<script lang="ts">
  import { onDestroy } from 'svelte';
  import { pustiAudio } from '$lib/audio-manager.js';
  import {
    dijagnostikaAktivna,
    zabiljeziKlijentskoOdbrojavanje,
    zabiljeziPaintOdbrojavanja,
  } from '$lib/dijagnostika-odbrojavanja.js';
  import { dohvatiPomakSataMs, imaUzorakSata } from '$lib/sinkronizacija-partije.js';

  /** Autoritativni rok prve runde (ISO). */
  let { rokIso, partijaId = '' }: { rokIso: string; partijaId?: string } = $props();

  let broj = $state<number | null>(null);
  let intervalId: ReturnType<typeof setInterval> | null = null;
  let zadnjaOdsviranaSek = Number.POSITIVE_INFINITY;

  function ocisti() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  function azuriraj() {
    const rokMs = new Date(rokIso).getTime();
    const sada = Date.now();
    const preostaloMs = rokMs - sada;
    if (preostaloMs <= 0) {
      if (broj !== null && dijagnostikaAktivna()) {
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'tick',
          partijaId: partijaId || undefined,
          faza: 'pocetak',
          deadlineIso: rokIso,
          broj: null,
          preostaloMsDateNow: preostaloMs,
          detalj: 'broj_promjena',
        });
      }
      broj = null;
      ocisti();
      return;
    }
    const preostaloSek = Math.min(3, Math.max(1, Math.ceil(preostaloMs / 1000)));
    const brojPromijenjen = preostaloSek !== broj;
    broj = preostaloSek;
    if (brojPromijenjen && dijagnostikaAktivna()) {
      const pomak = imaUzorakSata() ? dohvatiPomakSataMs() : 0;
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'tick',
        partijaId: partijaId || undefined,
        faza: 'pocetak',
        deadlineIso: rokIso,
        broj: preostaloSek,
        preostaloMsDateNow: preostaloMs,
        preostaloMsPomakSata: rokMs - (sada + pomak),
        pomakSataMs: pomak,
        detalj: 'broj_promjena',
      });
      zabiljeziPaintOdbrojavanja({
        partijaId: partijaId || undefined,
        faza: 'pocetak',
        deadlineIso: rokIso,
        broj: preostaloSek,
      });
    }
    if (preostaloSek < zadnjaOdsviranaSek) {
      zadnjaOdsviranaSek = preostaloSek;
      pustiAudio('odbrojavanje-single-count-sound');
    }
  }

  $effect(() => {
    ocisti();
    zadnjaOdsviranaSek = Number.POSITIVE_INFINITY;
    if (!rokIso) {
      broj = null;
      return;
    }
    if (dijagnostikaAktivna()) {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'countdown_mount',
        partijaId: partijaId || undefined,
        faza: 'pocetak',
        deadlineIso: rokIso,
      });
    }
    azuriraj();
    intervalId = setInterval(azuriraj, 250);
    return () => ocisti();
  });

  onDestroy(ocisti);
</script>

{#if broj !== null}
  <div class="pocetno-odbrojavanje" data-testid="pocetno-odbrojavanje" aria-live="polite">
    <p class="pocetno-odbrojavanje-naslov">Igra počinje za</p>
    <p class="pocetno-odbrojavanje-broj">{broj}</p>
  </div>
{:else}
  <p class="priprema-partije" data-testid="pocetno-odbrojavanje-cekanje">Igra počinje…</p>
{/if}

<style>
  .pocetno-odbrojavanje {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 120px;
    padding: 16px 0;
    text-align: center;
  }
  .pocetno-odbrojavanje-naslov {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-baza);
    font-weight: 600;
  }
  .pocetno-odbrojavanje-broj {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: clamp(3rem, 12vw, 4.5rem);
    font-weight: 700;
    line-height: 1;
    color: var(--boja-tekst-osnovni);
    min-width: 1.2em;
  }
  .priprema-partije {
    padding: 16px 0;
    color: var(--boja-tekst-sekundarni);
    text-align: center;
  }
</style>
