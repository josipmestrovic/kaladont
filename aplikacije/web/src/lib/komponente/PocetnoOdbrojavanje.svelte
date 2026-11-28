<script lang="ts">
  import { onDestroy } from 'svelte';
  import { pustiAudio } from '$lib/audio-manager.js';
  import {
    dijagnostikaAktivna,
    postaviKontekstAudioOdbrojavanja,
    zabiljeziKlijentskoOdbrojavanje,
    zabiljeziPaintOdbrojavanja,
  } from '$lib/dijagnostika-odbrojavanja.js';
  import { dohvatiPomakSataMs, imaUzorakSata } from '$lib/sinkronizacija-partije.js';

  /** Autoritativni rok prve runde (ISO). */
  let { rokIso, partijaId = '' }: { rokIso: string; partijaId?: string } = $props();

  let broj = $state<number | null>(null);
  let intervalId: ReturnType<typeof setInterval> | null = null;

  function ocisti() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  $effect(() => {
    const rok = rokIso;
    const pid = partijaId;
    ocisti();
    // Lokalni (ne-$state) brojači — čitanje `$state broj` unutar efekta bi ga restartalo.
    let prikazaniBroj: number | null = null;
    let zadnjaOdsviranaSek = Number.POSITIVE_INFINITY;

    if (!rok) {
      broj = null;
      return;
    }

    if (dijagnostikaAktivna()) {
      try {
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'countdown_mount',
          partijaId: pid || undefined,
          faza: 'pocetak',
          deadlineIso: rok,
        });
      } catch {
        /* ignore */
      }
    }

    function azuriraj() {
      const rokMs = Date.parse(rok);
      const sada = Date.now();
      if (!Number.isFinite(rokMs)) {
        prikazaniBroj = null;
        broj = null;
        ocisti();
        return;
      }
      const preostaloMs = rokMs - sada;
      if (preostaloMs <= 0) {
        if (prikazaniBroj !== null && dijagnostikaAktivna()) {
          try {
            zabiljeziKlijentskoOdbrojavanje({
              dogadaj: 'tick',
              partijaId: pid || undefined,
              faza: 'pocetak',
              deadlineIso: rok,
              broj: null,
              preostaloMsDateNow: preostaloMs,
              detalj: 'broj_promjena',
            });
          } catch {
            /* ignore */
          }
        }
        prikazaniBroj = null;
        broj = null;
        ocisti();
        return;
      }
      const preostaloSek = Math.min(3, Math.max(1, Math.ceil(preostaloMs / 1000)));
      const brojPromijenjen = preostaloSek !== prikazaniBroj;
      prikazaniBroj = preostaloSek;
      broj = preostaloSek;
      if (brojPromijenjen && dijagnostikaAktivna()) {
        try {
          const pomak = imaUzorakSata() ? dohvatiPomakSataMs() : 0;
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'tick',
            partijaId: pid || undefined,
            faza: 'pocetak',
            deadlineIso: rok,
            broj: preostaloSek,
            preostaloMsDateNow: preostaloMs,
            preostaloMsPomakSata: rokMs - (sada + pomak),
            pomakSataMs: pomak,
            detalj: 'broj_promjena',
          });
          zabiljeziPaintOdbrojavanja({
            partijaId: pid || undefined,
            faza: 'pocetak',
            deadlineIso: rok,
            broj: preostaloSek,
          });
        } catch {
          /* ignore */
        }
      }
      if (preostaloSek < zadnjaOdsviranaSek) {
        zadnjaOdsviranaSek = preostaloSek;
        postaviKontekstAudioOdbrojavanja({
          partijaId: pid || undefined,
          faza: 'pocetak',
          deadlineIso: rok,
          broj: preostaloSek,
        });
        try {
          pustiAudio('odbrojavanje-single-count-sound');
        } finally {
          postaviKontekstAudioOdbrojavanja(null);
        }
      }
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
