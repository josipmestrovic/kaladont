<script lang="ts">
  import { podijeliTrenutnuRijec } from '$lib/trenutna-rijec.js';

  const NAJVECI_FONT_PX = 25;
  const NAJMANJI_FONT_PX = 14;

  /** Kompaktni prikaz trenutne riječi s autoritativnim nastavkom sa servera. */
  let {
    rijec = null,
    trazenaSlova = null,
  }: {
    rijec: string | null;
    trazenaSlova: string | null;
  } = $props();

  const dijelovi = $derived(podijeliTrenutnuRijec(rijec, trazenaSlova));

  /** Smanji font samo da duga riječ stane u jedan red. Visina ekrana ovo ne dira. */
  function stisniNaSirinu(node: HTMLElement, _rijec: string | null) {
    const mjeri = () => {
      const roditelj = node.parentElement;
      if (!roditelj) return;
      let velicina = NAJVECI_FONT_PX;
      node.style.fontSize = `${velicina}px`;
      const dostupno = roditelj.clientWidth;
      while (velicina > NAJMANJI_FONT_PX && node.scrollWidth > dostupno) {
        velicina -= 1;
        node.style.fontSize = `${velicina}px`;
      }
    };
    mjeri();
    const promatrac = new ResizeObserver(mjeri);
    if (node.parentElement) promatrac.observe(node.parentElement);
    const fontovi = typeof document === 'undefined' ? null : document.fonts;
    fontovi?.addEventListener('loadingdone', mjeri);
    void fontovi?.ready.then(mjeri);
    return {
      update(_sljedeca: string | null) {
        mjeri();
      },
      destroy() {
        promatrac.disconnect();
        fontovi?.removeEventListener('loadingdone', mjeri);
      },
    };
  }
</script>

<div class="mobilna-trenutna-rijec" data-testid="mobilna-trenutna-rijec" aria-live="polite">
  {#if dijelovi.tijelo !== null}
    {#key rijec}
      <p class="mobilna-trenutna-rijec__rijec" aria-label={rijec ?? undefined} use:stisniNaSirinu={rijec}><span class="mobilna-trenutna-rijec__tijelo">{dijelovi.tijelo}</span>{#if dijelovi.zavrsetak}<span class="mobilna-trenutna-rijec__zavrsetak">{dijelovi.zavrsetak}</span>{/if}</p>
    {/key}
  {/if}
</div>

<style>
  .mobilna-trenutna-rijec {
    box-sizing: border-box;
    display: flex;
    justify-content: center;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    margin-block: 0;
    text-align: center;
    padding: 0;
  }

  .mobilna-trenutna-rijec__rijec {
    display: inline-block;
    box-sizing: border-box;
    max-width: 100%;
    margin: 0;
    padding: 8px 14px 6px;
    border: 2px solid var(--boja-kartica-rijeci-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-kartica-rijeci-pozadina);
    font-family: var(--font-naslov);
    font-size: 25px;
    font-weight: 800;
    line-height: 1.35;
    letter-spacing: var(--razmak-slova-rijeci);
    text-transform: uppercase;
    color: var(--boja-kartica-rijeci-tekst);
    white-space: nowrap;
    transform-origin: center center;
    /* Gameplay signal — animacija ostaje i uz reduced motion. */
    animation: mobilna-trenutna-rijec-ulaz 320ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }

  @keyframes mobilna-trenutna-rijec-ulaz {
    from {
      opacity: 0;
      transform: scale(0.84);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .mobilna-trenutna-rijec__rijec {
      /* Gameplay signal — animacija ostaje i uz reduced motion. */
      animation: mobilna-trenutna-rijec-ulaz 320ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
    }
  }

  .mobilna-trenutna-rijec__tijelo {
    color: inherit;
  }

  .mobilna-trenutna-rijec__zavrsetak {
    color: var(--boja-kartica-rijeci-isticanje);
    text-decoration: underline;
    text-decoration-color: var(--boja-kartica-rijeci-isticanje);
    text-decoration-thickness: from-font;
    text-underline-offset: 0.22em;
  }
</style>
