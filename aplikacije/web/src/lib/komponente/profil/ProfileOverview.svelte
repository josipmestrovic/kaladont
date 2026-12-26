<script lang="ts">
  import KaladontDnkGraf from '$lib/komponente/KaladontDnkGraf.svelte';
  import FormaIgraca from '$lib/komponente/FormaIgraca.svelte';
  import {
    imaStvarniNapredak,
    koraciStoDalje,
    prikaziNapredakIzazovaNaPregledu,
    prikaziPrazanPregled,
    prikaziStoDalje,
  } from '$lib/profil-prazan.js';
  import MjestaNaLjestvicama from './MjestaNaLjestvicama.svelte';
  import OsobniRekordi from './OsobniRekordi.svelte';
  import TrobojStatistika from './TrobojStatistika.svelte';
  import NapredakIzazova from './NapredakIzazova.svelte';
  import DetaljnaStatistika from './DetaljnaStatistika.svelte';
  import ProfilPrazanPregled from './ProfilPrazanPregled.svelte';
  import ProfilStoDalje from './ProfilStoDalje.svelte';
  import { formaTroboja, type JavniDioProfila, type OsobniRekordi as OsobniRekordiTip } from './tipovi.js';

  let {
    profil,
    vlasnik = false,
    jeGost = false,
    treningZavrsenLokalno = false,
  }: {
    profil: JavniDioProfila;
    vlasnik?: boolean;
    jeGost?: boolean;
    treningZavrsenLokalno?: boolean;
  } = $props();

  const forma = $derived(formaTroboja(profil));
  const troboj = $derived(profil.formati?.tri_igraca);
  const rekordi = $derived.by((): OsobniRekordiTip => {
    if (profil.osobniRekordi) return profil.osobniRekordi;
    return {
      najboljiNizPobjeda: forma?.najboljiNiz ?? 0,
      nizPrihvacenihRijeci: profil.dnk.metrike.nizPrihvacenihRijeci,
      najduzaRijec: profil.statistikaRijeci?.najduzaRijec ?? null,
      najduzaRijecGrafemi: profil.statistikaRijeci?.najduzaRijecGrafemi ?? 0,
      najbrziPrihvaceniPotezMs: null,
    };
  });
  const napredakIzazova = $derived(profil.napredakIzazova ?? {
    trenutniLevel: 1,
    zavrseniIzazovi: 0,
    zvjezdice: 0 as const,
    napredakDoSljedeceg: { zavrseno: 0, ukupno: 15 },
    milestoneNagrade: [],
  });
  const prazan = $derived(prikaziPrazanPregled(profil));
  const napredakIzvanJavnih = $derived(imaStvarniNapredak(profil));
  const izazoviNaPregledu = $derived(prikaziNapredakIzazovaNaPregledu(profil));
  const koraci = $derived(koraciStoDalje({ profil, jeGost, treningZavrsenLokalno }));
  const stoDalje = $derived(prikaziStoDalje({ vlasnik, profil, jeGost, treningZavrsenLokalno }));
</script>

<section id="pregled" class="pregled" aria-label="Pregled profila">
  {#if prazan}
    <ProfilPrazanPregled {vlasnik} imaNapredakIzvanJavnih={napredakIzvanJavnih} />
    <KaladontDnkGraf profil={profil.dnk} naslov="Kaladont DNK" />
    {#if izazoviNaPregledu}
      <NapredakIzazova napredak={napredakIzazova} />
    {/if}
    {#if stoDalje}
      <ProfilStoDalje {koraci} />
    {/if}
  {:else}
    <OsobniRekordi {rekordi} />
    {#key profil.igracId}
      <MjestaNaLjestvicama igracId={profil.igracId} />
    {/key}
    <section class="brza-igra" aria-labelledby="brza-igra-naslov">
      <h2 id="brza-igra-naslov">Brza igra</h2>
      <TrobojStatistika
        odigrane={troboj?.odigrane ?? 0}
        pobjede={troboj?.pobjede ?? 0}
      />
      <DetaljnaStatistika
        metrike={profil.dnk.metrike}
        prosjekBodova={troboj && troboj.odigrane > 0 ? troboj.prosjekBodova : null}
      />
      {#if forma}
        <FormaIgraca {forma} mod="tri_igraca" sakrijNajboljiNiz={true} />
      {/if}
    </section>
    <section class="ostalo" aria-labelledby="ostalo-naslov">
      <h2 id="ostalo-naslov">Ostalo</h2>
      <KaladontDnkGraf profil={profil.dnk} naslov="Kaladont DNK" />
      <NapredakIzazova napredak={napredakIzazova} />
    </section>
    {#if stoDalje}
      <ProfilStoDalje {koraci} />
    {/if}
  {/if}
</section>

<style>
  .pregled {
    display: grid;
    gap: 28px;
  }
  .brza-igra,
  .ostalo {
    display: grid;
    gap: 16px;
  }
  .brza-igra > h2,
  .ostalo > h2 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 1.7rem;
  }
  .brza-igra :global(h3),
  .ostalo :global(h3) {
    font-size: 1.1rem;
  }
</style>
