<script lang="ts">
  /**
   * C06: prezentacijski chrome za privatni 5+ fokus.
   * Ne premješta MobilniUnos — samo klasa na hostu + status/timer.
   */
  import { onDestroy } from 'svelte';
  import TimerCrta from '$lib/komponente/TimerCrta.svelte';
  import { jeValjaniIstekIsoZaMobilniPrikaz } from '$lib/timer-poteza.js';

  let {
    hostEl = null,
    tvojRed = false,
    timerUključen = false,
    istekPotezaIso = null,
    serverVrijemeIso = '',
    trajanjePotezaSek = 30,
    partijaId = '',
    turnToken = null,
  }: {
    hostEl?: HTMLElement | null;
    tvojRed?: boolean;
    timerUključen?: boolean;
    istekPotezaIso?: string | null;
    serverVrijemeIso?: string;
    trajanjePotezaSek?: number;
    partijaId?: string;
    turnToken?: string | null;
  } = $props();

  const KLASA_HOSTA = 'mg-fokus5plus';
  let oznaceniHost: HTMLElement | null = null;

  function skiniKlasu(el: HTMLElement | null) {
    el?.classList.remove(KLASA_HOSTA);
  }

  $effect(() => {
    const host = hostEl;
    if (oznaceniHost && oznaceniHost !== host) {
      skiniKlasu(oznaceniHost);
      oznaceniHost = null;
    }
    if (!host) return;
    host.classList.add(KLASA_HOSTA);
    oznaceniHost = host;
    return () => {
      skiniKlasu(host);
      if (oznaceniHost === host) oznaceniHost = null;
    };
  });

  onDestroy(() => {
    skiniKlasu(oznaceniHost);
    oznaceniHost = null;
  });

  const pokaziTimer = $derived(
    timerUključen &&
      jeValjaniIstekIsoZaMobilniPrikaz(istekPotezaIso) &&
      trajanjePotezaSek > 0,
  );
</script>

<div
  class="mg-fokus5plus-chrome"
  class:mg-fokus5plus-chrome--timer={pokaziTimer}
  data-testid="mobilni-fokus5plus"
  aria-live="polite"
>
  {#if pokaziTimer && istekPotezaIso}
    <div class="mg-fokus5plus-timer">
      <TimerCrta
        raspored="zaglavlje"
        istekIso={istekPotezaIso}
        {serverVrijemeIso}
        trajanjeSek={trajanjePotezaSek}
        {partijaId}
        {turnToken}
      />
    </div>
  {/if}
  {#if tvojRed}
    <p class="mg-fokus5plus-status">TVOJ RED</p>
  {/if}
</div>

<style>
  .mg-fokus5plus-chrome {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    box-sizing: border-box;
    width: 100%;
    min-height: 2.1rem;
    margin: 0 0 0.35rem;
    padding: 6px 12px;
    overflow: hidden;
    border-radius: 11px;
    background: color-mix(in srgb, var(--boja-povrsina-3) 88%, #000);
  }

  .mg-fokus5plus-chrome--timer {
    background: color-mix(in srgb, var(--boja-povrsina-3) 70%, #000);
  }

  .mg-fokus5plus-timer {
    display: block;
    position: absolute;
    inset: 0;
    width: auto;
    pointer-events: none;
  }

  .mg-fokus5plus-status {
    position: relative;
    z-index: 1;
    display: block;
    margin: 0;
    padding: 0 3.6rem;
    color: var(--boja-uspjeh-tekst);
    font-family: var(--font-naslov);
    font-size: 0.92rem;
    font-weight: 800;
    letter-spacing: 0.1em;
    line-height: 1.15;
    text-align: center;
  }

  .mg-fokus5plus-chrome--timer .mg-fokus5plus-status {
    color: var(--boja-krem);
    text-shadow:
      -1px -1px 0 #0f3b31,
      1px -1px 0 #0f3b31,
      -1px 1px 0 #0f3b31,
      1px 1px 0 #0f3b31,
      0 0 3px rgb(15 59 49 / 75%);
  }

  .mg-fokus5plus-chrome:not(.mg-fokus5plus-chrome--timer) .mg-fokus5plus-status {
    padding-inline: 0;
  }
</style>
