<script lang="ts">
  import { podijeliTrenutnuRijec } from '$lib/trenutna-rijec.js';

  /** Kompaktni prikaz trenutne riječi s autoritativnim nastavkom sa servera. */
  let {
    rijec = null,
    trazenaSlova = null,
  }: {
    rijec: string | null;
    trazenaSlova: string | null;
  } = $props();

  const dijelovi = $derived(podijeliTrenutnuRijec(rijec, trazenaSlova));
</script>

<div class="mobilna-trenutna-rijec" data-testid="mobilna-trenutna-rijec" aria-live="polite">
  {#if dijelovi.tijelo !== null}
    <p class="mobilna-trenutna-rijec__rijec" aria-label={rijec ?? undefined}><span class="mobilna-trenutna-rijec__tijelo">{dijelovi.tijelo}</span>{#if dijelovi.zavrsetak}<span class="mobilna-trenutna-rijec__zavrsetak">{dijelovi.zavrsetak}</span>{/if}</p>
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
    padding: 14px 8px 8px;
  }

  .mobilna-trenutna-rijec__rijec {
    display: inline-block;
    box-sizing: border-box;
    max-width: 100%;
    margin: 0;
    padding: 6px 14px;
    border: 2px solid var(--boja-kartica-rijeci-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-kartica-rijeci-pozadina);
    font-family: var(--font-naslov);
    font-size: 25px;
    font-weight: 800;
    line-height: 1.1;
    letter-spacing: 0.12em;
    color: var(--boja-kartica-rijeci-tekst);
    overflow-wrap: anywhere;
  }

  .mobilna-trenutna-rijec__tijelo {
    color: inherit;
  }

  .mobilna-trenutna-rijec__zavrsetak {
    color: var(--boja-kartica-rijeci-isticanje);
    text-decoration: underline;
    text-decoration-color: var(--boja-kartica-rijeci-isticanje);
    text-decoration-thickness: from-font;
    text-underline-offset: 1px;
  }
</style>
