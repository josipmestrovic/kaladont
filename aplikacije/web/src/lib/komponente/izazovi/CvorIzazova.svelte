<script lang="ts">
  import type { StavkaKatalogaIzazovaDto } from 'zajednicko';
  import { PRAG_DUGE_RIJECI_IZAZOVA } from 'zajednicko';

  const NAZIVI_REDOSLEDA: Record<1 | 2 | 3 | 4 | 5, string> = {
    1: 'Zagrijavanje',
    2: 'Skraćeno vrijeme',
    3: 'Duge riječi',
    4: 'Perfekcionizam',
    5: 'Sve odjednom',
  };

  let {
    kartica,
    pocniOvdje = false,
    startOnemogucen = false,
    onOtvori,
  }: {
    kartica: StavkaKatalogaIzazovaDto;
    pocniOvdje?: boolean;
    startOnemogucen?: boolean;
    onOtvori: (kartica: StavkaKatalogaIzazovaDto) => void;
  } = $props();

  const naziv = $derived(NAZIVI_REDOSLEDA[kartica.redoslijedUFormatu]);
  const zakljucanFinale = $derived(kartica.redoslijedUFormatu === 5 && kartica.status === 'zakljucan');

  function uvjetiKratko(): string {
    const dijelovi: string[] = [];
    if ((kartica.ciljevi.dugeRijeci ?? 0) > 0) {
      dijelovi.push(`${kartica.ciljevi.dugeRijeci}× ≥${PRAG_DUGE_RIJECI_IZAZOVA}`);
    }
    if (kartica.ciljevi.bezPogreske) dijelovi.push('bez pogreške');
    if (kartica.turnDurationMs < 30_000) {
      dijelovi.push(`${Math.round(kartica.turnDurationMs / 1000)} s`);
    }
    return dijelovi.join(' · ') || 'Pobjedi';
  }
</script>

<article
  class="cvor"
  class:lijevo={kartica.redoslijedUFormatu % 2 === 1}
  class:desno={kartica.redoslijedUFormatu % 2 === 0}
  class:zakljucan={kartica.status === 'zakljucan'}
  class:zavrsen={kartica.status === 'zavrsen'}
  class:dostupan={kartica.status === 'dostupan'}
  class:pocni={pocniOvdje}
  data-testid={`izazov-kartica-${kartica.id}`}
  data-status={kartica.status}
>
  {#if pocniOvdje}
    <p class="pocni-oznaka" data-testid="izazov-pocni-ovdje">Počni ovdje</p>
  {/if}
  {#if zakljucanFinale}
    <div class="cvor-lokot">
      <img src="/ikone/ui-zakljucano-zatvoreni-lokot.webp" alt="" width="28" height="28" />
      <p>Za otključavanje pobjedi sva 4 prethodna izazova.</p>
    </div>
  {:else}
    <button
      type="button"
      class="cvor-gumb"
      data-testid={`izazov-igraj-${kartica.id}`}
      disabled={kartica.status === 'zakljucan' || startOnemogucen}
      aria-label={`${kartica.status === 'zavrsen' ? 'Ponovi izazov' : kartica.status === 'zakljucan' ? 'Zaključan izazov' : 'Prihvati izazov'}, ${naziv}`}
      onclick={() => onOtvori(kartica)}
    >
      <span class="cvor-glava">
        <h4>{naziv}</h4>
        {#if kartica.status === 'zavrsen'}
          <span class="kvacica" aria-hidden="true">✓</span>
        {:else if kartica.status === 'zakljucan'}
          <img class="lokot" src="/ikone/ui-zakljucano-zatvoreni-lokot.webp" alt="" width="18" height="18" />
        {/if}
      </span>
      <span class="cvor-uvjet">{uvjetiKratko()}</span>
    </button>
  {/if}
</article>

<style>
  .cvor {
    position: relative;
    width: min(100%, 280px);
    min-height: 72px;
  }
  .cvor.lijevo { align-self: flex-start; }
  .cvor.desno { align-self: flex-end; }
  .cvor-gumb {
    display: grid;
    gap: 4px;
    width: 100%;
    min-height: 72px;
    padding: 10px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: 12px;
    background: var(--boja-povrsina);
    color: inherit;
    text-align: left;
    cursor: pointer;
    font: inherit;
  }
  .cvor.zavrsen .cvor-gumb {
    border-color: var(--boja-zlato-obrub);
  }
  .cvor.zakljucan .cvor-gumb,
  .cvor-gumb:disabled {
    opacity: 0.68;
    cursor: default;
    background: var(--boja-povrsina-3);
  }
  .cvor.pocni .cvor-gumb {
    box-shadow: inset 0 0 0 2px var(--boja-zuta-krema);
  }
  .cvor-glava {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    align-items: center;
  }
  h4 {
    margin: 0;
    font-size: var(--tekst-baza);
  }
  .cvor-uvjet {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
    font-weight: 700;
  }
  .kvacica { color: var(--boja-zlato-tekst); font-weight: 800; }
  .lokot { width: 18px; height: 18px; object-fit: contain; }
  .pocni-oznaka {
    margin: 0 0 4px;
    font-size: var(--tekst-sitni);
    font-weight: 800;
    color: var(--boja-tekst-osnovni);
  }
  .cvor-lokot {
    display: grid;
    gap: 8px;
    justify-items: center;
    padding: 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: 12px;
    background: var(--boja-povrsina-3);
    text-align: center;
  }
  .cvor-lokot p {
    margin: 0;
    font-size: var(--tekst-sitni);
    font-weight: 700;
  }
</style>
