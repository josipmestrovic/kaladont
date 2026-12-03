<script lang="ts">
  /**
   * Kompaktni prikaz zadnje riječi + autoritativna tražena slova (C05).
   * Ističe sufiks samo ako riječ završava na trazenaSlova (NFC).
   */
  let {
    rijec = null,
    trazenaSlova = null,
    jeSustav = false,
  }: {
    rijec: string | null;
    trazenaSlova: string | null;
    /** Sustavska riječ ne ističe sufiks; uputa „Nastavi na” ostaje. */
    jeSustav?: boolean;
  } = $props();

  const dijelovi = $derived.by(() => {
    const rijecNfc = rijec?.normalize('NFC') ?? null;
    const slovaNfc = trazenaSlova?.normalize('NFC') ?? null;
    const nastavak = slovaNfc && slovaNfc.length > 0 ? slovaNfc : null;

    if (!rijecNfc || rijecNfc.length === 0) {
      return { tijelo: null as string | null, zavrsetak: null as string | null, nastavak };
    }

    if (
      !jeSustav &&
      nastavak &&
      rijecNfc.toLocaleLowerCase('hr').endsWith(nastavak.toLocaleLowerCase('hr'))
    ) {
      const duljinaSufiksa = nastavak.length;
      return {
        tijelo: rijecNfc.slice(0, rijecNfc.length - duljinaSufiksa),
        zavrsetak: rijecNfc.slice(rijecNfc.length - duljinaSufiksa),
        nastavak,
      };
    }

    return { tijelo: rijecNfc, zavrsetak: null as string | null, nastavak };
  });
</script>

<div class="mobilna-trenutna-rijec" data-testid="mobilna-trenutna-rijec" aria-live="polite">
  {#if dijelovi.tijelo !== null}
    <p class="mobilna-trenutna-rijec__rijec" aria-label={rijec ?? undefined}><span class="mobilna-trenutna-rijec__tijelo">{dijelovi.tijelo}</span>{#if dijelovi.zavrsetak}<span class="mobilna-trenutna-rijec__zavrsetak">{dijelovi.zavrsetak}</span>{/if}</p>
  {/if}
  {#if dijelovi.nastavak && !dijelovi.zavrsetak}
    <p class="mobilna-trenutna-rijec__uputa">
      <span class="mobilna-trenutna-rijec__uputa-tekst">Nastavi na</span>
      <strong class="mobilna-trenutna-rijec__slova">{dijelovi.nastavak.toUpperCase()}</strong>
    </p>
  {/if}
</div>

<style>
  .mobilna-trenutna-rijec {
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    text-align: center;
    padding: 4px 8px 0;
  }

  .mobilna-trenutna-rijec__rijec {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 23px;
    font-weight: 700;
    line-height: 1.2;
    color: var(--boja-tekst-naslov);
    overflow-wrap: anywhere;
  }

  .mobilna-trenutna-rijec__tijelo {
    color: inherit;
  }

  .mobilna-trenutna-rijec__zavrsetak {
    color: var(--boja-isticanje-slova);
    text-decoration: underline;
    text-decoration-color: var(--boja-isticanje-slova);
    text-decoration-thickness: from-font;
    text-underline-offset: 1px;
  }

  .mobilna-trenutna-rijec__uputa {
    margin: 4px 0 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: center;
    gap: 0.35em;
    font-size: 15px;
    line-height: 1.25;
    color: var(--boja-tekst-sekundarni);
  }

  .mobilna-trenutna-rijec__uputa-tekst {
    font-weight: 600;
  }

  .mobilna-trenutna-rijec__slova {
    color: var(--boja-isticanje-slova);
    font-family: var(--font-naslov);
    font-size: 1.15em;
    font-weight: 700;
    letter-spacing: 0.02em;
  }
</style>
