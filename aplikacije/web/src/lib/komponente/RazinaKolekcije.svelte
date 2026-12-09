<script lang="ts">
  import type { KolekcijaSazetak } from '$lib/komponente/kolekcija-sazetak.js';

  let { kolekcija, ugradeno = false }: { kolekcija: KolekcijaSazetak; ugradeno?: boolean } = $props();

  const prag = $derived(kolekcija.kolekcionarskaRazina.sljedeciPrag);
  const sirina = $derived(
    prag ? Math.min(100, (kolekcija.ukupnoOtkljucano / prag) * 100) : 0,
  );
</script>

<div class="razina" class:ugradeno>
  <div class="razina-sazetak">
    <div class="razina-sljedeca">
      <span>Kolekcijska razina</span>
      <strong>{kolekcija.kolekcionarskaRazina.naziv}</strong>
    </div>
    <div class="ukupno-otkljucano">
      <b>{kolekcija.ukupnoOtkljucano.toLocaleString('hr-HR')} / {kolekcija.ukupnoDostupno.toLocaleString('hr-HR')} riječi</b>
      <span>Ukupno otključanih riječi</span>
    </div>
  </div>
  {#if prag !== null}
    <div class="napredak-kolekcije">
      <div class="napredak-zaglavlje">
        <small>Sljedeća razina: {kolekcija.kolekcionarskaRazina.sljedeciNaziv}</small>
        <span class="brojac-napretka">{kolekcija.ukupnoOtkljucano} / {prag}</span>
      </div>
      <div
        class="traka-kolekcije"
        role="progressbar"
        aria-valuemin="0"
        aria-valuemax={prag}
        aria-valuenow={Math.min(kolekcija.ukupnoOtkljucano, prag)}
        aria-label={`${kolekcija.ukupnoOtkljucano} od ${prag} riječi`}
      >
        <span style={`width: ${sirina}%`}></span>
      </div>
      <small>Još {kolekcija.kolekcionarskaRazina.doSljedece} novih riječi do sljedeće razine.</small>
    </div>
  {:else}
    <small>Najviša razina dosegnuta</small>
  {/if}
</div>

<style>
  .razina {
    display: grid;
    gap: 12px;
    margin: 0 0 18px;
    padding: 18px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina-2);
  }
  .razina.ugradeno {
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
  }
  .razina-sazetak { display: flex; align-items: end; justify-content: space-between; gap: 20px; }
  .razina-sljedeca, .ukupno-otkljucano { display: grid; gap: 5px; }
  .razina strong { font-family: var(--font-naslov); font-size: 1.6rem; color: var(--boja-isticanje-tekst); }
  .razina b { font-size: 1.2rem; }
  .razina small { color: var(--boja-tekst-sekundarni); }
  .napredak-kolekcije { display: grid; gap: 5px; }
  .napredak-zaglavlje { display: flex; justify-content: space-between; gap: 12px; }
  .brojac-napretka { color: var(--boja-tekst-sekundarni); font-size: .9rem; font-weight: 700; }
  .traka-kolekcije { width: 100%; height: 8px; overflow: hidden; border-radius: 999px; background: var(--boja-obrub); }
  .traka-kolekcije span { display: block; height: 100%; border-radius: inherit; background: var(--boja-isticanje-slova); transition: width .25s ease; }

  @media (max-width: 999px) {
    .razina-sazetak { align-items: start; flex-direction: column; gap: 12px; }
  }
</style>
