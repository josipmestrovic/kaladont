<script lang="ts">
  import { dohvatiStanjeSanducica } from '$lib/stanje-sanducica.svelte.js';

  let { velicina = 44 }: { velicina?: number } = $props();

  const stanje = dohvatiStanjeSanducica();
  const imaNeprocitanih = $derived(stanje.brojNeprocitanih > 0);
  const badgeTekst = $derived(
    stanje.brojNeprocitanih > 9 ? '9+' : String(stanje.brojNeprocitanih),
  );
  const aria = $derived(
    imaNeprocitanih
      ? `Obavijesti, ${stanje.brojNeprocitanih} nepročitane`
      : 'Obavijesti',
  );

  const IKONA_ZVONO = '/ikone/obavijesti-zvono.webp';
</script>

<a href="/obavijesti" class="sanducic-ikona" aria-label={aria} style={`--sanducic-velicina: ${velicina}px`}>
  <img
    class="ikona"
    src={IKONA_ZVONO}
    alt=""
    aria-hidden="true"
    width={velicina}
    height={velicina}
  />
  {#if imaNeprocitanih}
    <span class="badge" aria-hidden="true">{badgeTekst}</span>
  {/if}
</a>

<style>
  .sanducic-ikona {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--sanducic-velicina, 44px);
    height: var(--sanducic-velicina, 44px);
    min-width: 44px;
    min-height: 44px;
    text-decoration: none;
    flex-shrink: 0;
    overflow: visible;
  }

  .ikona {
    width: var(--sanducic-velicina, 44px);
    height: var(--sanducic-velicina, 44px);
    object-fit: contain;
    display: block;
  }

  .badge {
    position: absolute;
    top: -2px;
    right: -6px;
    z-index: 1;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--boja-crvena);
    color: #fff;
    font-family: var(--font-tijelo);
    font-size: 14px;
    font-weight: 800;
    line-height: 20px;
    text-align: center;
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--boja-pozadina) 80%, transparent);
    pointer-events: none;
  }

  @media (min-width: 1000px) {
    .badge {
      top: -3px;
      right: -8px;
      min-width: 22px;
      height: 22px;
      padding: 0 6px;
      font-size: 16px;
      line-height: 22px;
    }
  }
</style>