<script lang="ts">
  /**
   * Horizontalna progress crta + sekunde za mobilni fokus unos.
   * Ista vremenska logika i pred-istek SFX kao TimerPrsten (#177).
   */
  import { pustiAudio } from '$lib/audio-manager.js';
  import {
    dohvatiPomakSataMs,
    imaUzorakSata,
    osigurajSidroSesije,
  } from '$lib/klijentski-sat.js';
  import { smijePustitiPredIstek } from '$lib/odbrojavanje-prikaz.js';
  import { preostaloMsPoteza } from '$lib/timer-poteza.js';

  interface Props {
    istekIso: string;
    serverVrijemeIso: string;
    trajanjeSek: number;
    /** `zaglavlje`: sekunde gore desno + tanka crta ispod (mobilni fokus). */
    raspored?: 'obicni' | 'zaglavlje';
    partijaId?: string;
    turnToken?: string | null;
  }

  const {
    istekIso,
    serverVrijemeIso,
    trajanjeSek,
    raspored = 'obicni',
    partijaId = '',
    turnToken = null,
  }: Props = $props();

  let preostaliUdio = $state(1);
  let preostaleSekunde = $state(0);

  $effect(() => {
    const trajanjeMs = Math.max(1, trajanjeSek * 1000);
    const sidro = osigurajSidroSesije();
    void istekIso;
    void serverVrijemeIso;

    const osvjezi = () => {
      const sadaMonotonicMs = performance.now();
      let pomakSataMs = dohvatiPomakSataMs();
      if (!imaUzorakSata()) {
        const serverMs = Date.parse(serverVrijemeIso);
        if (Number.isFinite(serverMs)) {
          const wallSada = sidro.bazaWallMs + (sadaMonotonicMs - sidro.bazaMonotonicMs);
          pomakSataMs = serverMs - wallSada;
        }
      }
      const preostaloMs = preostaloMsPoteza({
        istekIso,
        pomakSataMs,
        sadaMonotonicMs,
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

  $effect(() => {
    if (!pulsira || !partijaId || !turnToken) return;
    if (smijePustitiPredIstek({ partijaId, turnToken })) {
      pustiAudio('pred-istek-vremena');
    }
  });
</script>

<div
  class="timer-crta"
  class:timer-crta--zaglavlje={raspored === 'zaglavlje'}
  class:pulsira
  role="timer"
  aria-label={`Preostalo vrijeme: ${preostaleSekunde} sekundi`}
>
  <div class="timer-crta-staza" aria-hidden="true">
    <div class="timer-crta-napredak" style={`transform: scaleX(${preostaliUdio})`}></div>
  </div>
  <strong class="timer-crta-sekunde"
    >{preostaleSekunde}{raspored === 'zaglavlje' ? ' s' : ''}</strong
  >
</div>

<style>
  .timer-crta {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
  }
  .timer-crta--zaglavlje {
    display: block;
    position: relative;
    width: 100%;
  }
  .timer-crta--zaglavlje .timer-crta-sekunde {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    min-width: 3.2ch;
    font-size: 16px;
  }
  .timer-crta--zaglavlje .timer-crta-staza {
    width: 100%;
    height: 3px;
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
  .timer-crta.pulsira .timer-crta-napredak {
    background: var(--boja-crvena);
  }
  .timer-crta.pulsira .timer-crta-sekunde {
    color: var(--boja-crvena);
  }
  .timer-crta.pulsira .timer-crta-napredak,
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
    .timer-crta.pulsira .timer-crta-sekunde {
      animation: none;
    }
  }
</style>
