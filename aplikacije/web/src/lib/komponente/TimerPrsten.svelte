<script lang="ts">
  /**
   * SVG prsten koji se prazni prema serverovom roku.
   * Zajedničko sidro + živi RTT pomak (#177).
   * Nula na UI ≠ eliminacija.
   * varijanta mobilni-prekrov: veći broj, prekrivajući prsten za kompaktni stol (C05).
   */
  import { pustiAudio } from '$lib/audio-manager.js';
  import {
    dohvatiPomakSataMs,
    osigurajPasivniUzorakIzIso,
    osigurajSidroSesije,
  } from '$lib/klijentski-sat.js';
  import { smijePustitiPredIstek } from '$lib/odbrojavanje-prikaz.js';
  import { preostaloMsPoteza } from '$lib/timer-poteza.js';

  interface Props {
    istekIso: string;
    serverVrijemeIso: string;
    trajanjeSek: number;
    velicina?: number;
    partijaId?: string;
    turnToken?: string | null;
    /** Zadržano; upozorenje pred istek čuju svi, ne samo lokalni igrač. */
    lokalniNaPotezu?: boolean;
    promijeniNemirAvatara?: (nemiran: boolean) => void;
    /** standard = desktop; mobilni-prekrov = kompaktni prekrivajući prsten. */
    varijanta?: 'standard' | 'mobilni-prekrov';
    /** Jači prsten dok je lokalni igrač na redu u aktivnoj fazi. */
    pojacan?: boolean;
  }

  const {
    istekIso,
    serverVrijemeIso,
    trajanjeSek,
    velicina = 56,
    partijaId = '',
    turnToken = null,
    lokalniNaPotezu = false,
    promijeniNemirAvatara = () => undefined,
    varijanta = 'standard',
    pojacan = false,
  }: Props = $props();
  const POLUMJER = 46;
  const OPSEG = 2 * Math.PI * POLUMJER;

  let preostaliUdio = $state(1);
  let preostaleSekunde = $state(0);

  $effect(() => {
    const trajanjeMs = Math.max(1, trajanjeSek * 1000);
    // Jednom usidri fallback; zatim samo zajednički sat (bez lokalnog re-računanja pomaka).
    osigurajPasivniUzorakIzIso(serverVrijemeIso);
    const sidro = osigurajSidroSesije();
    void istekIso;

    const osvjezi = () => {
      const preostaloMs = preostaloMsPoteza({
        istekIso,
        pomakSataMs: dohvatiPomakSataMs(),
        sadaMonotonicMs: performance.now(),
        bazaMonotonicMs: sidro.bazaMonotonicMs,
        bazaWallMs: sidro.bazaWallMs,
      });
      preostaliUdio = Math.max(0, Math.min(1, preostaloMs / trajanjeMs));
      preostaleSekunde = Math.max(0, Math.ceil(preostaloMs / 1000));
    };

    osvjezi();
    const interval = setInterval(osvjezi, 200);
    return () => clearInterval(interval);
  });

  const preostaloMs = $derived(preostaliUdio * Math.max(1, trajanjeSek * 1000));
  const pulsira = $derived(preostaloMs > 0 && preostaloMs < 5_000);
  const avatarJeNemiran = $derived(preostaloMs > 0 && preostaloMs < 3_000);

  $effect(() => {
    promijeniNemirAvatara(avatarJeNemiran);
    return () => promijeniNemirAvatara(false);
  });

  $effect(() => {
    let ziv = true;
    if (pulsira && partijaId && turnToken) {
      const tokenPriOkidanju = turnToken;
      const partijaPriOkidanju = partijaId;
      if (
        smijePustitiPredIstek({
          partijaId: partijaPriOkidanju,
          turnToken: tokenPriOkidanju,
          lokalniNaPotezu,
        })
      ) {
        pustiAudio('pred-istek-vremena', {
          partijaId: partijaPriOkidanju,
          stale: () =>
            ziv &&
            turnToken === tokenPriOkidanju &&
            partijaId === partijaPriOkidanju &&
            pulsira,
        });
      }
    }
    return () => {
      ziv = false;
    };
  });
</script>

<svg
  class={[
    'timer-prsten ulazni-puls',
    { pulsira, pojacan, 'mobilni-prekrov': varijanta === 'mobilni-prekrov' },
  ]}
  viewBox="0 0 100 100"
  width={velicina}
  height={velicina}
  role="img"
  aria-label={`Preostalo vrijeme: ${preostaleSekunde} sekundi`}
>
  <circle cx="50" cy="50" r={POLUMJER} fill="none" class="timer-staza" stroke-width="6" />
  <circle
    cx="50"
    cy="50"
    r={POLUMJER}
    fill="none"
    class="timer-napredak"
    stroke-width="6"
    stroke-linecap="round"
    stroke-dasharray={OPSEG}
    stroke-dashoffset={OPSEG * (1 - preostaliUdio)}
    transform="rotate(-90 50 50)"
  />
  {#if varijanta === 'mobilni-prekrov'}
    <circle class="timer-prekrov-ispuna" cx="50" cy="50" r="40" />
  {:else}
    <circle class="timer-broj-podloga" cx="50" cy="50" r="17" />
  {/if}
  <text class="timer-broj" x="50" y="50" text-anchor="middle" dominant-baseline="central">
    {preostaleSekunde}
  </text>
</svg>

<style>
  .timer-prsten {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 2;
    pointer-events: none;
    contain: layout paint;
    isolation: isolate;
    will-change: transform, opacity;
  }

  /* Desktop standard: zadrži postojeći (broken) selektor — bez promjene ponašanja. */
  .timer-prsten:not(.mobilni-prekrov) circle:last-child {
    transition: stroke-dashoffset 0.2s linear;
  }

  /* Mobilni prekrov: dashoffset na stvarnom napretku. */
  .timer-prsten.mobilni-prekrov .timer-napredak {
    transition: stroke-dashoffset 0.2s linear, stroke 180ms ease;
  }

  .timer-staza {
    stroke: var(--boja-obrub-jaci);
  }

  .timer-napredak {
    stroke: var(--boja-isticanje-slova);
    transition: stroke 180ms ease;
  }

  .timer-prsten.pojacan .timer-staza,
  .timer-prsten.pojacan .timer-napredak {
    stroke-width: 8;
  }

  .timer-prsten.pojacan.mobilni-prekrov .timer-staza,
  .timer-prsten.pojacan.mobilni-prekrov .timer-napredak {
    stroke-width: 9;
  }

  .timer-prsten.pojacan .timer-broj-podloga {
    stroke-width: 3;
  }

  :global(html[data-tema='svijetla']) .timer-napredak {
    stroke: #2fa98c;
  }

  .timer-broj-podloga {
    fill: var(--boja-mint);
    stroke: var(--boja-krem);
    stroke-width: 2;
    transition: fill 180ms ease;
  }

  .timer-broj {
    fill: var(--boja-krem);
    font-family: var(--font-naslov);
    font-size: 19px;
    font-weight: 700;
  }

  .timer-prekrov-ispuna {
    fill: color-mix(in srgb, var(--boja-mint) 82%, #0f2e28);
  }

  .timer-prsten.mobilni-prekrov .timer-broj {
    fill: var(--boja-krem, #f5f0e6);
    font-size: 30px;
  }

  .timer-prsten.mobilni-prekrov .timer-staza {
    stroke-width: 7;
  }

  .timer-prsten.mobilni-prekrov .timer-napredak {
    stroke-width: 7;
  }

  .timer-prsten.pulsira .timer-napredak,
  :global(html[data-tema='svijetla']) .timer-prsten.pulsira .timer-napredak {
    stroke: var(--boja-crvena);
  }

  .timer-prsten.pulsira .timer-broj-podloga {
    fill: var(--boja-crvena);
  }

  .timer-prsten.mobilni-prekrov.pulsira .timer-prekrov-ispuna {
    fill: color-mix(in srgb, var(--boja-crvena) 78%, #3a1010);
  }

  .timer-prsten.pulsira {
    animation: timer-puls 0.6s ease-in-out infinite;
  }

  .timer-prsten.ulazni-puls {
    animation: timer-ulaz 0.7s ease-out both;
  }

  .timer-prsten.ulazni-puls.pulsira {
    animation: timer-puls 0.6s ease-in-out infinite;
  }

  @keyframes timer-puls {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.5; }
  }

  @keyframes timer-ulaz {
    0% { opacity: 0.2; transform: scale(0.82); }
    55% { opacity: 1; transform: scale(1.12); }
    100% { opacity: 1; transform: scale(1); }
  }

  @media (prefers-reduced-motion: reduce) {
    .timer-prsten.ulazni-puls,
    .timer-prsten.ulazni-puls.pulsira {
      animation: none;
    }

    .timer-prsten:not(.mobilni-prekrov) circle:last-child,
    .timer-prsten.mobilni-prekrov .timer-napredak {
      transition: none;
    }
  }
</style>
