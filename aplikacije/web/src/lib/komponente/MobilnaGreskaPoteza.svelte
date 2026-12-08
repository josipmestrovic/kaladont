<script lang="ts">
  /**
   * Kompaktni mobilni popup odbijene riječi (#222 C04).
   * Ne posjeduje VV listener; mount u gornjem slotu hosta.
   */
  import { TRAJANJE_MOBILNE_GRESKE_MS } from '$lib/mobilna-greska-poteza.js';

  let {
    id,
    tekst,
    startedAt,
    expiresAt,
    sadaMs = Date.now(),
    prijava = null,
    porukaPrijave = null,
    onPrijavi,
    onPritisakPrijave,
  }: {
    id: string;
    tekst: string;
    startedAt: number;
    expiresAt: number;
    /** Za sinkronizaciju progress animacije nakon povratka iz pozadine. */
    sadaMs?: number;
    prijava?: { natpis: string; onemogucen: boolean } | null;
    porukaPrijave?: string | null;
    onPrijavi?: () => void;
    /** pointerdown: zadrži popup i ne skidaj fokus s unosa. */
    onPritisakPrijave?: () => void;
  } = $props();

  const preostalo = $derived(Math.max(0, expiresAt - sadaMs));
  const ukupno = $derived(Math.max(1, expiresAt - startedAt));
  const progressOmjer = $derived(Math.min(1, preostalo / ukupno));
  const progressTrajanje = $derived(`${preostalo}ms`);
</script>

<div
  class="mobilna-greska-poteza"
  id={id}
  role="status"
  aria-live="polite"
  data-testid="mobilna-greska-poteza"
  data-started-at={startedAt}
  data-expires-at={expiresAt}
>
  <p class="mobilna-greska-poteza__tekst">
    <img src="/ikone/ui-upozorenje-narancasti-usklicnik.webp" alt="" width="34" height="34" />
    <span>{tekst}</span>
    {#if prijava}
      <button
        type="button"
        class="mobilna-greska-poteza__prijava"
        data-testid="prijava-odbijene-rijeci"
        disabled={prijava.onemogucen}
        onpointerdown={(event) => {
          event.preventDefault();
          onPritisakPrijave?.();
        }}
        onclick={() => onPrijavi?.()}
      >{prijava.natpis}</button>
    {/if}
    {#if porukaPrijave}
      <span class="mobilna-greska-poteza__poruka-prijave" role="alert">{porukaPrijave}</span>
    {/if}
  </p>
  <div class="mobilna-greska-poteza__traka" aria-hidden="true">
    {#key expiresAt}
      <div
        class="mobilna-greska-poteza__progress"
        style={`--mg-progress-start: ${progressOmjer}; --mg-progress-ms: ${progressTrajanje}; --mg-progress-max: ${TRAJANJE_MOBILNE_GRESKE_MS}ms;`}
      ></div>
    {/key}
  </div>
</div>

<style>
  .mobilna-greska-poteza {
    position: absolute;
    z-index: 2;
    top: env(safe-area-inset-top, 0px);
    right: 0;
    left: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: auto;
    max-width: 100%;
    max-height: max(
      2.75rem,
      calc(var(--mobilna-greska-slot-visina, 3.125rem) + 2rem - env(safe-area-inset-top, 0px))
    );
    overflow: hidden;
    pointer-events: auto;
    padding: 6px 12px 5px;
    border-radius: 0;
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-suptilna);
    border: 1px solid var(--boja-rub);
    border-bottom: 0;
  }

  .mobilna-greska-poteza__tekst {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-height: 0;
    margin: 0;
    font-size: 18px;
    line-height: 1.3;
    font-weight: 600;
    color: var(--boja-tekst-naslov);
    text-align: center;
    overflow-wrap: anywhere;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .mobilna-greska-poteza__prijava {
    position: relative;
    flex: none;
    margin: 0 0 0 auto;
    padding: 0 8px;
    min-height: 0;
    height: 1.3em;
    border: 0;
    border-radius: 6px;
    background: color-mix(in srgb, var(--boja-akcent) 22%, transparent);
    color: var(--boja-akcent);
    font: inherit;
    font-size: 16px;
    font-weight: 800;
    line-height: 1.3;
    cursor: pointer;
  }

  .mobilna-greska-poteza__prijava::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: max(100%, 44px);
    height: max(100%, 44px);
    transform: translate(-50%, -50%);
  }

  .mobilna-greska-poteza__poruka-prijave {
    flex: none;
    color: var(--boja-crvena);
    font-size: 14px;
    font-weight: 700;
  }

  .mobilna-greska-poteza__prijava:disabled {
    cursor: default;
    opacity: 0.85;
  }

  .mobilna-greska-poteza__tekst img {
    flex: none;
    width: 33.6px;
    height: 33.6px;
    margin-right: -6px;
    object-fit: contain;
  }

  .mobilna-greska-poteza__traka {
    flex: 0 0 2px;
    width: calc(100% + 26px);
    margin: 5px -13px -5px;
    height: 2px;
    border-radius: 0;
    background: color-mix(in srgb, var(--boja-rub) 70%, transparent);
    overflow: hidden;
  }

  .mobilna-greska-poteza__progress {
    /* Ovo je odbrojavanje roka obavijesti, ne ukrasna animacija. */
    height: 100%;
    width: 100%;
    border-radius: inherit;
    background: var(--boja-akcent, #c45c26);
    transform-origin: left;
    transform: scaleX(var(--mg-progress-start, 1));
    animation: mobilna-greska-progress var(--mg-progress-ms, 4000ms) linear forwards;
  }

  @keyframes mobilna-greska-progress {
    from {
      transform: scaleX(var(--mg-progress-start, 1));
    }
    to {
      transform: scaleX(0);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .mobilna-greska-poteza__progress {
      animation: none;
      transform: scaleX(var(--mg-progress-start, 1));
    }
  }

</style>
