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
  }: {
    id: string;
    tekst: string;
    startedAt: number;
    expiresAt: number;
    /** Za sinkronizaciju progress animacije nakon povratka iz pozadine. */
    sadaMs?: number;
  } = $props();

  const preostalo = $derived(Math.max(0, expiresAt - sadaMs));
  const ukupno = $derived(Math.max(1, expiresAt - startedAt));
  const progressPostotak = $derived(Math.min(100, (preostalo / ukupno) * 100));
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
  <p class="mobilna-greska-poteza__tekst">{tekst}</p>
  <div class="mobilna-greska-poteza__traka" aria-hidden="true">
    <div
      class="mobilna-greska-poteza__progress"
      style={`--mg-progress-start: ${progressPostotak}%; --mg-progress-ms: ${progressTrajanje}; --mg-progress-max: ${TRAJANJE_MOBILNE_GRESKE_MS}ms;`}
    ></div>
  </div>
</div>

<style>
  .mobilna-greska-poteza {
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
    max-height: 4.75rem;
    pointer-events: none;
    padding: 6px 12px 5px;
    border-radius: 8px;
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-suptilna);
    border: 1px solid var(--boja-rub);
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .mobilna-greska-poteza__tekst {
    margin: 0;
    font-size: 18px;
    line-height: 1.3;
    font-weight: 600;
    color: var(--boja-tekst-naslov);
    overflow-wrap: anywhere;
  }

  .mobilna-greska-poteza__traka {
    margin-top: 5px;
    height: 2px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--boja-rub) 70%, transparent);
    overflow: hidden;
  }

  .mobilna-greska-poteza__progress {
    height: 100%;
    width: var(--mg-progress-start, 100%);
    border-radius: inherit;
    background: var(--boja-akcent, #c45c26);
    transform-origin: left center;
    animation: mobilna-greska-progress var(--mg-progress-ms, 4000ms) linear forwards;
  }

  @keyframes mobilna-greska-progress {
    from {
      width: var(--mg-progress-start, 100%);
    }
    to {
      width: 0%;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .mobilna-greska-poteza__progress {
      animation: none;
      width: var(--mg-progress-start, 100%);
    }
  }
</style>
