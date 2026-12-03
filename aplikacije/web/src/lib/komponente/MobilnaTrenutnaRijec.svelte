<script lang="ts">
  import { zadnjaDva } from 'zajednicko';

  /** Kompaktni prikaz trenutne riječi s istaknutim zadnjim dvama grafemima. */
  let { rijec = null }: { rijec: string | null } = $props();

  const dijelovi = $derived.by(() => {
    const rijecNfc = rijec?.normalize('NFC') ?? null;

    if (!rijecNfc || rijecNfc.length === 0) {
      return { tijelo: null as string | null, zavrsetak: null as string | null };
    }

    const zavrsetak = zadnjaDva(rijecNfc);
    return {
      tijelo: rijecNfc.slice(0, rijecNfc.length - zavrsetak.length),
      zavrsetak,
    };
  });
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
    border: 2px solid #11100e;
    border-radius: var(--radijus-kontrola);
    background: #1a1815;
    font-family: var(--font-naslov);
    font-size: 25px;
    font-weight: 800;
    line-height: 1.1;
    letter-spacing: 0.12em;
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
</style>
