<script lang="ts">
  import { onMount } from 'svelte';
  import RazinaKolekcije from '$lib/komponente/RazinaKolekcije.svelte';
  import { dohvatiKolekcijuSazetak, type KolekcijaSazetak } from '$lib/komponente/kolekcija-sazetak.js';
  import type { JavniDioProfila } from './tipovi.js';

  let {
    profil,
    javni = false,
    onDetalj,
  }: {
    profil: JavniDioProfila;
    javni?: boolean;
    onDetalj: (detalj: 'dostignuca' | 'kolekcija') => void;
  } = $props();

  let kolekcija = $state<KolekcijaSazetak | null>(null);
  let ucitavaKolekciju = $state(true);
  let greskaKolekcije = $state<string | null>(null);

  const postotakZvjezdica = $derived(
    profil.dostignuca.maksimalnoZvjezdica > 0
      ? Math.min(100, (100 * profil.dostignuca.ukupnoZvjezdica) / profil.dostignuca.maksimalnoZvjezdica)
      : 0,
  );
  const putanja = $derived(javni ? `/profil/javni/${profil.igracId}/kolekcija` : '/profil/kolekcija');

  onMount(() => {
    let ziv = true;
    dohvatiKolekcijuSazetak(putanja)
      .then((sazetak) => {
        if (ziv) kolekcija = sazetak;
      })
      .catch((greska: unknown) => {
        if (ziv) greskaKolekcije = greska instanceof Error ? greska.message : 'Kolekciju nije moguće učitati.';
      })
      .finally(() => {
        if (ziv) ucitavaKolekciju = false;
      });
    return () => {
      ziv = false;
    };
  });
</script>

<div class="zbirka-kartice">
  <section class="zbirka-kartica" aria-labelledby="zbirka-dostignuca-naslov">
    <h3 id="zbirka-dostignuca-naslov">Dostignuća</h3>
    <div class="sazetak">
      <div>
        <strong>{profil.dostignuca.ukupnoZvjezdica} / {profil.dostignuca.maksimalnoZvjezdica}</strong>
        <span>Osvojene zvjezdice</span>
      </div>
      <div>
        <strong>{profil.dostignuca.ukupnoOtkljucanih} / {profil.dostignuca.dostignuca.length}</strong>
        <span>Otključana dostignuća</span>
      </div>
    </div>
    <div
      class="traka"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax={profil.dostignuca.maksimalnoZvjezdica}
      aria-valuenow={profil.dostignuca.ukupnoZvjezdica}
      aria-label={`Zvjezdice: ${profil.dostignuca.ukupnoZvjezdica} od ${profil.dostignuca.maksimalnoZvjezdica}`}
    >
      <span style={`width: ${postotakZvjezdica}%`}></span>
    </div>
    <div class="zbirka-akcije">
      <button id="zbirka-vidi-dostignuca" type="button" onclick={() => onDetalj('dostignuca')}>Vidi sve →</button>
      {#if !javni}
        <a href="/dostignuca" data-testid="zbirka-otvori-dostignuca">Otvori sva dostignuća</a>
      {/if}
    </div>
  </section>

  <section class="zbirka-kartica" aria-labelledby="zbirka-kolekcija-naslov">
    <h3 id="zbirka-kolekcija-naslov">Kolekcija riječi</h3>
    {#if greskaKolekcije}
      <p class="greska" role="alert">{greskaKolekcije}</p>
    {:else if ucitavaKolekciju || !kolekcija}
      <p class="meta" role="status">Učitavanje…</p>
    {:else}
      <RazinaKolekcije {kolekcija} ugradeno />
    {/if}
    <div class="zbirka-akcije">
      <button id="zbirka-vidi-kolekcija" type="button" onclick={() => onDetalj('kolekcija')}>Vidi sve →</button>
      {#if !javni}
        <a href="/kolekcija" data-testid="zbirka-otvori-kolekcija">Otvori cijelu kolekciju</a>
      {/if}
    </div>
  </section>
</div>

<style>
  .zbirka-kartice {
    display: grid;
    gap: 12px;
  }
  .zbirka-kartica {
    display: grid;
    gap: 12px;
    align-content: start;
    padding: 18px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina-2);
  }
  h3 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 1.2rem;
  }
  .sazetak {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .sazetak div { display: grid; gap: 4px; }
  .sazetak strong { font-family: var(--font-naslov); font-size: 1.35rem; color: var(--boja-isticanje-tekst); }
  .sazetak span, .meta { color: var(--boja-tekst-sekundarni); font-size: var(--tekst-sitni); }
  .meta { margin: 0; }
  .traka {
    height: 8px;
    overflow: hidden;
    border-radius: 999px;
    background: var(--boja-obrub);
  }
  .traka span { display: block; height: 100%; background: var(--boja-isticanje-slova); }
  .zbirka-akcije {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: 10px;
  }
  .zbirka-akcije a { font-weight: 700; }
  button {
    justify-self: end;
    padding: 8px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 2px solid var(--boja-fokus);
    outline-offset: 2px;
  }
  .greska { margin: 0; color: var(--boja-poraz-tekst); }

  @media (min-width: 800px) {
    .zbirka-kartice { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
</style>
