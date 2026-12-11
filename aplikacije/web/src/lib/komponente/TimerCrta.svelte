<script lang="ts">
  /**
   * Timer za mobilni fokus: `zaglavlje` = fill pozadine + sekunde desno;
   * `obicni` = horizontalna crta + sekunde.
   * Ista vremenska logika i pred-istek SFX kao TimerPrsten (#177).
   */
  import { pustiAudio } from '$lib/audio-manager.js';
  import {
    dohvatiPomakSataMs,
    osigurajPasivniUzorakIzIso,
    osigurajSidroSesije,
  } from '$lib/klijentski-sat.js';
  import { smijePustitiPredIstek } from '$lib/odbrojavanje-prikaz.js';
  import {
    jeValjaniIstekIsoZaMobilniPrikaz,
    preostaloMsPoteza,
  } from '$lib/timer-poteza.js';

  interface Props {
    istekIso: string;
    serverVrijemeIso: string;
    trajanjeSek: number;
    /** `zaglavlje`: fill cijelog reda + sekunde desno (bez crte). */
    raspored?: 'obicni' | 'zaglavlje';
    partijaId?: string;
    turnToken?: string | null;
    /** `pred-istek-vremena` samo kad je lokalni igrač na potezu. */
    lokalniNaPotezu?: boolean;
  }

  const {
    istekIso,
    serverVrijemeIso,
    trajanjeSek,
    raspored = 'obicni',
    partijaId = '',
    turnToken = null,
    lokalniNaPotezu = false,
  }: Props = $props();

  let preostaliUdio = $state(1);
  let preostaleSekunde = $state(0);

  $effect(() => {
    const trajanjeMs = Math.max(1, trajanjeSek * 1000);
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
  const jeZaglavlje = $derived(raspored === 'zaglavlje');

  $effect(() => {
    let ziv = true;
    // Isti unmount stale guard kao TimerPrsten; mobilni deadline mora ostati valjan.
    if (
      pulsira &&
      partijaId &&
      turnToken &&
      jeValjaniIstekIsoZaMobilniPrikaz(istekIso)
    ) {
      const tokenPriOkidanju = turnToken;
      const partijaPriOkidanju = partijaId;
      const istekPriOkidanju = istekIso;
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
            lokalniNaPotezu &&
            turnToken === tokenPriOkidanju &&
            partijaId === partijaPriOkidanju &&
            istekIso === istekPriOkidanju &&
            jeValjaniIstekIsoZaMobilniPrikaz(istekIso) &&
            pulsira,
        });
      }
    }
    return () => {
      ziv = false;
    };
  });
</script>

{#if jeZaglavlje}
  <div
    class="timer-crta timer-crta--zaglavlje"
    class:pulsira
    role="timer"
    aria-label={`Preostalo vrijeme: ${preostaleSekunde} sekundi`}
  >
    <div class="timer-crta-punjenje" aria-hidden="true" style={`transform: scaleX(${preostaliUdio})`}
    ></div>
    <strong class="timer-crta-sekunde">{preostaleSekunde} s</strong>
  </div>
{:else}
  <div
    class="timer-crta"
    class:pulsira
    role="timer"
    aria-label={`Preostalo vrijeme: ${preostaleSekunde} sekundi`}
  >
    <div class="timer-crta-staza" aria-hidden="true">
      <div class="timer-crta-napredak" style={`transform: scaleX(${preostaliUdio})`}></div>
    </div>
    <strong class="timer-crta-sekunde">{preostaleSekunde}</strong>
  </div>
{/if}

<style>
  .timer-crta {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
  }
  .timer-crta--zaglavlje {
    position: absolute;
    inset: 0;
    display: block;
    width: auto;
    gap: 0;
    pointer-events: none;
  }
  .timer-crta-punjenje {
    position: absolute;
    inset: 0;
    transform-origin: left center;
    background: var(--boja-isticanje-slova);
    transition: transform 0.2s linear, background-color 180ms ease;
  }
  .timer-crta--zaglavlje .timer-crta-sekunde {
    position: absolute;
    top: 50%;
    right: 12px;
    z-index: 1;
    transform: translateY(-50%);
    min-width: 3.2ch;
    font-size: 15px;
    pointer-events: auto;
  }
  .timer-crta-staza {
    flex: 1;
    min-width: 0;
    height: 4px;
    overflow: hidden;
    border-radius: 999px;
    background: color-mix(in srgb, var(--boja-obrub-jaci) 70%, transparent);
  }
  .timer-crta-napredak {
    width: 100%;
    height: 100%;
    transform-origin: left center;
    border-radius: inherit;
    background: var(--boja-isticanje-slova);
    transition: transform 0.2s linear, background-color 180ms ease;
  }
  .timer-crta-sekunde {
    flex: none;
    min-width: 1.5ch;
    color: var(--boja-isticanje-slova);
    font-family: var(--font-naslov);
    font-size: 18px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    line-height: 1;
    text-align: right;
    transition: color 180ms ease;
  }
  .timer-crta--zaglavlje .timer-crta-sekunde {
    /* Isti kontrastni tretman kao TVOJ RED preko žutog / crvenog fill-a. */
    color: var(--boja-krem);
    text-shadow:
      -1px -1px 0 #0f3b31,
      1px -1px 0 #0f3b31,
      -1px 1px 0 #0f3b31,
      1px 1px 0 #0f3b31,
      0 0 3px rgb(15 59 49 / 75%);
  }
  .timer-crta.pulsira .timer-crta-napredak,
  .timer-crta.pulsira .timer-crta-punjenje {
    background: var(--boja-crvena);
  }
  .timer-crta.pulsira:not(.timer-crta--zaglavlje) .timer-crta-sekunde {
    color: var(--boja-crvena);
  }
  .timer-crta.pulsira.timer-crta--zaglavlje .timer-crta-sekunde {
    color: var(--boja-krem);
  }
  .timer-crta.pulsira .timer-crta-napredak,
  .timer-crta.pulsira .timer-crta-punjenje,
  .timer-crta.pulsira .timer-crta-sekunde {
    animation: timer-crta-puls 0.6s ease-in-out infinite;
  }
  @keyframes timer-crta-puls {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.55;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .timer-crta.pulsira .timer-crta-napredak,
    .timer-crta.pulsira .timer-crta-punjenje,
    .timer-crta.pulsira .timer-crta-sekunde {
      animation: none;
    }
  }
</style>
