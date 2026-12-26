<script lang="ts">
  import type { DefinicijaDostignuca } from 'zajednicko';
  import { tekstOstvarenostiIgraca } from 'zajednicko';
  import OstvarenostGlobalno from '$lib/komponente/OstvarenostGlobalno.svelte';
  import { ikonaDostignuca } from '$lib/ikone-dostignuca.js';
  import GumbPodijeli from '$lib/komponente/GumbPodijeli.svelte';
  import { tekstDijeljenjaDostignuca } from '$lib/dijeljenje/indeks.js';
  import type { UmamiIzvor } from '$lib/umami.js';
  import {
    ariaTekstNapretka,
    gostNeMozeNapredovati,
    izracunajNapredakPojasa,
    tekstGostNapomeneDostignuca,
    tekstSljedeceZvjezdice,
    tekstVrijednostiCilja,
  } from '$lib/dostignuca-prikaz.js';

  interface Dostignuce extends DefinicijaDostignuca {
    razina: number;
    vrijednost: number;
    sljedeciPrag: number | null;
    novo?: boolean;
    ostvarenostGlobalno?: number | null;
  }

  let {
    dostignuce,
    trenutniNiz = null,
    prikaziNovo = true,
    jeGost = false,
    prikaziShare = false,
    javniIgracIdZaShare = null,
    izvorShare = 'dostignuca',
  }: {
    dostignuce: Dostignuce;
    trenutniNiz?: number | null;
    prikaziNovo?: boolean;
    jeGost?: boolean;
    prikaziShare?: boolean;
    javniIgracIdZaShare?: string | null;
    izvorShare?: UmamiIzvor;
  } = $props();

  const pokaziNovo = $derived(prikaziNovo && Boolean(dostignuce.novo));
  const jeStalnoSiTu = $derived(dostignuce.id === 'stalno_si_tu');
  const napredak = $derived(izracunajNapredakPojasa(dostignuce));
  const tekstCilja = $derived(tekstSljedeceZvjezdice(dostignuce));
  const tekstVrijednosti = $derived(tekstVrijednostiCilja(dostignuce));
  const ariaNapretka = $derived(ariaTekstNapretka(dostignuce));
  const tekstOstvarenosti = $derived(tekstOstvarenostiIgraca(dostignuce.ostvarenostGlobalno));
  const gostNapomena = $derived(
    gostNeMozeNapredovati(dostignuce.id, jeGost) ? tekstGostNapomeneDostignuca(dostignuce.id) : null,
  );
  const tekstShare = $derived(
    prikaziShare && dostignuce.razina > 0
      ? tekstDijeljenjaDostignuca({
          naziv: dostignuce.naziv,
          razina: dostignuce.razina,
          maksimalnaRazina: dostignuce.pragovi.length,
          javniIgracId: javniIgracIdZaShare,
        })
      : '',
  );
</script>

<article
  class:otkljucano={dostignuce.razina > 0}
  class:novo={pokaziNovo}
  class:blizu={napredak.blizu}
  class="dostignuce-kartica"
>
  <div class="medaljon" aria-hidden="true"><img src={ikonaDostignuca(dostignuce.id)} alt="" loading="lazy" decoding="async" /></div>
  <div class="sadrzaj">
    <header>
      <div>
        <h2>{dostignuce.naziv}</h2>
      </div>
      <div class="zaglavlje-desno">
        {#if napredak.blizu}
          <span class="badge-blizu">Blizu</span>
        {/if}
        {#if pokaziNovo}
          <span class="badge-novo">Novo</span>
        {/if}
        <strong class="razina">{dostignuce.razina} / {dostignuce.pragovi.length}</strong>
      </div>
    </header>
    <div class="zvjezdice" aria-label={`${dostignuce.razina} od ${dostignuce.pragovi.length} razina`}>
      {#each dostignuce.pragovi as prag, indeks (prag)}
        <img
          src={indeks < dostignuce.razina ? '/ikone/27-zvjezdica-puna.webp' : '/ikone/26-zvjezdica-prazna.webp'}
          alt=""
          aria-hidden="true"
        />
      {/each}
    </div>
    <p class="opis">{dostignuce.opis}</p>
    {#if tekstOstvarenosti}
      <OstvarenostGlobalno postotak={dostignuce.ostvarenostGlobalno} />
    {/if}
    {#if jeStalnoSiTu && trenutniNiz !== null}
      <p class="cilj">Trenutni niz: {trenutniNiz} {trenutniNiz === 1 ? 'dan' : 'dana'}</p>
    {/if}
    {#if napredak.maksimalno}
      <p class="cilj">{jeStalnoSiTu ? `Najbolji niz: ${dostignuce.vrijednost} dana · ${tekstCilja}` : tekstCilja}</p>
    {:else}
      <p class="cilj">
        {tekstCilja}
        {#if tekstVrijednosti}
          <span> · {tekstVrijednosti}</span>
        {/if}
      </p>
    {/if}
    <div
      class="traka"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(napredak.postotak)}
      aria-valuetext={ariaNapretka}
      aria-label={ariaNapretka}
    >
      <span style={`width: ${napredak.postotak}%`}></span>
    </div>
    {#if gostNapomena}
      <p class="gost-napomena">{gostNapomena}</p>
    {/if}
    {#if tekstShare}
      <div class="dijeljenje">
        <GumbPodijeli
          tekst={tekstShare}
          natpis="Podijeli"
          ariaNatpis={`Podijeli dostignuće ${dostignuce.naziv}`}
          vrsta="dostignuce"
          izvor={izvorShare}
          kompaktan
          testId="gumb-podijeli-dostignuce"
        />
      </div>
    {/if}
  </div>
</article>

<style>
  .dostignuce-kartica {
    display: flex;
    gap: 16px;
    min-width: 0;
    padding: 18px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina-2);
    box-shadow: var(--sjena-suptilna);
  }

  .medaljon {
    display: grid;
    width: 68px;
    height: 68px;
    flex: 0 0 68px;
    place-items: center;
    border: 4px solid #d9a441;
    border-radius: 50%;
    background: #f4d88e;
    color: #704d14;
    box-shadow: inset 0 0 0 4px #ffe9a9, 0 3px 0 #b98227;
    font-family: var(--font-naslov);
    font-size: 28px;
    font-weight: 700;
  }
  .medaljon img { width: 56px; height: 56px; object-fit: contain; }

  .sadrzaj { min-width: 0; flex: 1; }
  header { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
  .zaglavlje-desno { display: flex; align-items: center; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
  .badge-novo,
  .badge-blizu {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 3px 7px;
    border-radius: var(--radijus-kontrola);
    font-size: 0.65rem;
    font-weight: 800;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .badge-novo {
    border: 1px solid var(--boja-zlato-obrub);
    background: var(--boja-zlato-pozadina);
    color: var(--boja-zlato-tekst);
  }
  .badge-blizu {
    border: 1px solid var(--boja-obrub-jaci, var(--boja-obrub));
    background: var(--boja-povrsina);
    color: var(--boja-isticanje-tekst);
  }
  h2 { margin: 0; font-family: var(--font-naslov); font-size: 1.25rem; }
  .razina { white-space: nowrap; color: var(--boja-isticanje-tekst); font-variant-numeric: tabular-nums; }
  .zvjezdice { display: flex; gap: 3px; margin: 4px 0 12px; }
  .zvjezdice img { width: 1.1rem; height: 1.1rem; object-fit: contain; }
  .opis, .cilj, .gost-napomena { margin: 0; color: var(--boja-tekst-sekundarni); font-size: var(--tekst-mali); }
  .cilj { margin-top: 10px; color: var(--boja-tekst-osnovni); font-weight: 700; }
  .cilj span { color: var(--boja-tekst-sekundarni); font-weight: 400; }
  .gost-napomena { margin-top: 8px; }
  .dijeljenje { margin-top: 10px; }
  .traka { height: 6px; margin-top: 7px; overflow: hidden; border-radius: 3px; background: var(--boja-obrub); }
  .traka span { display: block; height: 100%; background: var(--boja-isticanje-slova); transition: width 300ms ease; }
  :global(html[data-tema='svijetla']) .traka span { background: var(--boja-mint); }
  .dostignuce-kartica.novo {
    border-color: var(--boja-zlato-obrub);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--boja-zlato-obrub) 45%, transparent), var(--sjena-suptilna);
    animation: novo-sjaj 1.4s ease-in-out 2;
  }
  .dostignuce-kartica.blizu:not(.novo) {
    border-color: var(--boja-obrub-jaci, var(--boja-obrub));
  }
  .dostignuce-kartica:not(.otkljucano) .medaljon { filter: grayscale(0.8); opacity: 0.6; }

  @keyframes novo-sjaj {
    0%, 100% { box-shadow: 0 0 0 2px color-mix(in srgb, var(--boja-zlato-obrub) 35%, transparent), var(--sjena-suptilna); }
    50% { box-shadow: 0 0 0 4px color-mix(in srgb, var(--boja-zlato-obrub) 70%, transparent), var(--sjena-suptilna); }
  }

  @media (max-width: 999px) {
    .dostignuce-kartica { gap: 12px; padding: 14px; }
    .medaljon { width: 56px; height: 56px; flex-basis: 56px; font-size: 23px; }
  }

  @media (prefers-reduced-motion: reduce) {
    .traka span { transition: none; }
    .dostignuce-kartica.novo { animation: none; }
  }
</style>
