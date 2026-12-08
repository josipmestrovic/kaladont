<script lang="ts">
  import { onDestroy } from 'svelte';
  import {
    otkaziZvukoveOdbrojavanja,
    pustiAudio,
    zakaziZvukoveOdbrojavanja,
  } from '$lib/audio-manager.js';
  import {
    dijagnostikaAktivna,
    postaviKontekstAudioOdbrojavanja,
    zabiljeziKlijentskoOdbrojavanje,
    zabiljeziPaintOdbrojavanja,
  } from '$lib/dijagnostika-odbrojavanja.js';
  import { dohvatiPomakSataMs } from '$lib/klijentski-sat.js';
  import {
    izracunajPrijelazniTick,
    kljucOdbrojavanjeTicka,
    novoSidroOdbrojavanja,
    smijePustitiOdbrojavanjeTick,
  } from '$lib/odbrojavanje-prikaz.js';
  import { ODGODA_POCETKA_PARTIJE_MS } from 'zajednicko';

  /** Autoritativni rok prve runde (ISO). Null/prazno = waiting shell (Client Ready / post-expiry). */
  let {
    rokIso = null,
    partijaId = '',
    /** #188: tekst najave prvog igrača; undefined/null = bez najave (flag off / <2 aktivna). */
    tekstNajave = null,
    /** U zoni trenutne riječi: dvije kratke linije, bez visokog broja. */
    kompaktno = false,
    cekanjeEl = $bindable(null),
  }: {
    rokIso?: string | null;
    partijaId?: string;
    tekstNajave?: string | null;
    kompaktno?: boolean;
    cekanjeEl?: HTMLElement | null;
  } = $props();

  let broj = $state<number | null>(null);
  let intervalId: ReturnType<typeof setInterval> | null = null;

  function ocisti() {
    if (intervalId !== null) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  $effect(() => {
    const rok = rokIso?.trim() ? rokIso : '';
    const pid = partijaId;
    ocisti();
    let prikazaniBroj: number | null = null;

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

    const sidro = novoSidroOdbrojavanja();
    const deadlineMs = Date.parse(rok);
    const maxSek = Math.max(1, Math.ceil(ODGODA_POCETKA_PARTIJE_MS / 1000));
    if (Number.isFinite(deadlineMs)) {
      zakaziZvukoveOdbrojavanja({
        partijaId: pid || 'nepoznata',
        faza: 'pocetak',
        deadlineKljuc: rok,
        deadlineMs,
        maxSek,
        koristiPomakSata: true,
      });
    }

    function azuriraj() {
      const tick = izracunajPrijelazniTick({
        deadlineIso: rok,
        maxSek,
        prikazana: prikazaniBroj,
        sidro,
        sadaMonotonicMs: performance.now(),
      });
      const preostaloMs = tick.preostaloMs;
      const preostaloSek = tick.prikazana;

      if (preostaloSek == null) {
        // Zamrzni zadnji broj do montaže prve runde — ne vraćaj „Igra počinje…”.
        if (prikazaniBroj !== null && dijagnostikaAktivna()) {
          try {
            zabiljeziKlijentskoOdbrojavanje({
              dogadaj: 'tick',
              partijaId: pid || undefined,
              faza: 'pocetak',
              deadlineIso: rok,
              broj: prikazaniBroj,
              preostaloMsDateNow: Date.parse(rok) - Date.now(),
              detalj: 'zamrznuto_nakon_isteka',
            });
          } catch {
            /* ignore */
          }
        }
        ocisti();
        return;
      }

      const brojPromijenjen = preostaloSek !== prikazaniBroj;
      prikazaniBroj = preostaloSek;
      broj = preostaloSek;

      if (brojPromijenjen && dijagnostikaAktivna()) {
        try {
          const pomak = dohvatiPomakSataMs();
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'tick',
            partijaId: pid || undefined,
            faza: 'pocetak',
            deadlineIso: rok,
            broj: preostaloSek,
            preostaloMsDateNow: Date.parse(rok) - Date.now(),
            preostaloMsPomakSata: preostaloMs,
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

      // HTML poll fallback dijeli dedupe s Web schedule (zakazan/nastupio → skip).
      if (brojPromijenjen) {
        const kljuc = kljucOdbrojavanjeTicka({
          partijaId: pid || 'nepoznata',
          faza: 'pocetak',
          deadlineIso: rok,
          sekunda: preostaloSek,
        });
        if (smijePustitiOdbrojavanjeTick(kljuc)) {
          postaviKontekstAudioOdbrojavanja({
            partijaId: pid || undefined,
            faza: 'pocetak',
            deadlineIso: rok,
            broj: preostaloSek,
          });
          try {
            pustiAudio('odbrojavanje-single-count-sound', {
              partijaId: pid || undefined,
              faza: 'pocetak',
              deadlineIso: rok,
              broj: preostaloSek,
              stale: () => rokIso === rok && (partijaId || '') === pid,
            });
          } finally {
            postaviKontekstAudioOdbrojavanja(null);
          }
        }
      }
    }

    azuriraj();
    intervalId = setInterval(azuriraj, 250);
    return () => {
      ocisti();
      otkaziZvukoveOdbrojavanja({
        partijaId: pid || 'nepoznata',
        faza: 'pocetak',
        deadlineKljuc: rok,
      });
    };
  });

  onDestroy(ocisti);
</script>

<div
  class="pocetno-odbrojavanje"
  class:kompaktno
  data-testid="pocetno-odbrojavanje"
  aria-live="polite"
  bind:this={cekanjeEl}
>
  {#if broj !== null}
    {#if tekstNajave}
      <p class="pocetno-odbrojavanje-najava" data-testid="najava-prvog-igraca">{tekstNajave}</p>
    {/if}
    {#if kompaktno}
      <p class="pocetno-odbrojavanje-naslov">
        Igra počinje za <strong class="pocetno-odbrojavanje-broj">{broj}</strong>
      </p>
    {:else}
      <p class="pocetno-odbrojavanje-naslov">Igra počinje za</p>
      <p class="pocetno-odbrojavanje-broj">{broj}</p>
    {/if}
  {:else}
    <p class="priprema-partije" data-testid="pocetno-odbrojavanje-cekanje">Igra počinje…</p>
  {/if}
</div>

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
  .pocetno-odbrojavanje-najava {
    margin: 0;
    color: var(--boja-tekst-osnovni);
    font-size: var(--tekst-baza);
    font-weight: 700;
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
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    text-align: center;
  }
  .pocetno-odbrojavanje.kompaktno {
    min-height: 0;
    width: 100%;
    max-height: 100%;
    padding: 0;
    gap: 2px;
    overflow: hidden;
  }
  .pocetno-odbrojavanje.kompaktno .pocetno-odbrojavanje-najava,
  .pocetno-odbrojavanje.kompaktno .pocetno-odbrojavanje-naslov,
  .pocetno-odbrojavanje.kompaktno .priprema-partije {
    font-size: clamp(0.75rem, 4vw, 1rem);
    line-height: 1.2;
  }
  .pocetno-odbrojavanje.kompaktno .pocetno-odbrojavanje-broj {
    font-family: var(--font-naslov);
    font-size: 1.15em;
    font-weight: 700;
    line-height: 1;
    min-width: 0;
  }
</style>
