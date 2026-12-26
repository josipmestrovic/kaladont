<script lang="ts">
  import type { KolekcijaSazetak } from '$lib/komponente/kolekcija-sazetak.js';
  import {
    ariaTekstNapretkaKolekcije,
    postotakNapretkaKolekcije,
    tekstCiljaLegende,
    tekstJosRijeci,
  } from '$lib/kolekcija-prikaz.js';

  let {
    kolekcija,
    ugradeno = false,
    prikaziCilj = false,
  }: { kolekcija: KolekcijaSazetak; ugradeno?: boolean; prikaziCilj?: boolean } = $props();

  const prag = $derived(kolekcija.kolekcionarskaRazina.sljedeciPrag);
  const vrijednost = $derived(prag === null ? 0 : Math.min(kolekcija.ukupnoOtkljucano, prag));
  const sirina = $derived(postotakNapretkaKolekcije(kolekcija));
  const ariaTekst = $derived(ariaTekstNapretkaKolekcije(kolekcija));
</script>

<div class={['razina', { ugradeno }]}>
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
        aria-valuemin={0}
        aria-valuemax={prag}
        aria-valuenow={vrijednost}
        aria-valuetext={ariaTekst}
        aria-label={ariaTekst}
      >
        <span style={`width: ${sirina}%`}></span>
      </div>
      <small>{tekstJosRijeci(kolekcija.kolekcionarskaRazina.doSljedece ?? 0)} do sljedeće razine.</small>
    </div>
  {:else}
    <small>Najviša razina dosegnuta</small>
  {/if}
  {#if prikaziCilj}
    <small class="cilj-legende">{tekstCiljaLegende(kolekcija.ukupnoOtkljucano)}</small>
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
  .cilj-legende { display: block; }

  @media (max-width: 999px) {
    .razina-sazetak { align-items: start; flex-direction: column; gap: 12px; }
  }
  @media (prefers-reduced-motion: reduce) {
    .traka-kolekcije span { transition: none; }
  }
</style>
