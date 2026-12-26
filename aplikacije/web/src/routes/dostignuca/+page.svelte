<script lang="ts">
  import { onMount } from 'svelte';
  import DostignuceKartica from '$lib/komponente/DostignuceKartica.svelte';
  import {
    filtrirajDostignuca,
    KATEGORIJE_DOSTIGNUCA_REDOM,
    NAZIVI_KATEGORIJA_DOSTIGNUCA,
    odaberiBlizuOtkljucavanja,
    type FilterKategorijeDostignuca,
    type FilterStatusaDostignuca,
  } from '$lib/dostignuca-prikaz.js';
  import { imaStvarniNapredak } from '$lib/profil-prazan.js';
  import { osigurajProfil, stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import type { Dostignuce, VlastitiProfil } from '$lib/komponente/profil/tipovi.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let kategorija = $state<FilterKategorijeDostignuca>('sve');
  let status = $state<FilterStatusaDostignuca>('sva');
  let upit = $state('');
  let dohvatUTijeku = $state(true);

  const profil = $derived<VlastitiProfil | null>(
    stanjeProfila.potpun ? (stanjeProfila.profil as VlastitiProfil | null) : null,
  );
  const ucitava = $derived(
    !profil && (dohvatUTijeku || stanjeProfila.status !== 'greska'),
  );
  const greska = $derived(
    !profil && !dohvatUTijeku && stanjeProfila.status === 'greska'
      ? 'Neuspjelo dohvaćanje dostignuća.'
      : null,
  );
  const jeGost = $derived(profil?.vrsta === 'gost');
  const dostignuca = $derived(profil?.dostignuca.dostignuca ?? []);
  const blizu = $derived(odaberiBlizuOtkljucavanja(dostignuca));
  const nedavno = $derived(dostignuca.filter((d) => d.novo && d.razina > 0));
  const popis = $derived(
    filtrirajDostignuca(dostignuca, { kategorija, status, upit }),
  );
  const prikaziGostRegistraciju = $derived(Boolean(profil && jeGost && imaStvarniNapredak(profil)));

  function trenutniNiz(dostignuce: Dostignuce): number | null {
    if (dostignuce.id !== 'stalno_si_tu') return null;
    return profil?.aktivnostDana?.trenutniNiz ?? null;
  }

  onMount(() => {
    dohvatUTijeku = true;
    void osigurajProfil().finally(() => {
      dohvatUTijeku = false;
    });
  });
</script>

<svelte:head>
  <title>Dostignuća | Kaladont</title>
</svelte:head>

<main class="dostignuca-stranica">
  <header class="naslov">
    <h1>Dostignuća</h1>
    <p>Pregled zvjezdica, napretka i onoga što je blizu sljedeće razine.</p>
  </header>

  {#if greska}
    <p role="alert" class="greska">{greska}</p>
  {:else if ucitava || !profil}
    <section class="ucitavanje" role="status" aria-live="polite" aria-busy="true" data-testid="dostignuca-ucitavanje">
      <p>Učitavanje dostignuća…</p>
    </section>
  {:else}
    <section class="sazetak" aria-label="Sažetak zvjezdica">
      <div>
        <strong>{profil.dostignuca.ukupnoZvjezdica} / {profil.dostignuca.maksimalnoZvjezdica}</strong>
        <span>Osvojene zvjezdice</span>
      </div>
      <div>
        <strong>{profil.dostignuca.ukupnoOtkljucanih} / {profil.dostignuca.dostignuca.length}</strong>
        <span>Otključana dostignuća</span>
      </div>
    </section>

    {#if jeGost}
      <p class="gost-napomena" data-testid="dostignuca-gost-napomena">
        Napredak gosta ostaje na ovom uređaju. Registracijom isti identitet postaje račun i vrijedi i na drugim uređajima.
        {#if prikaziGostRegistraciju}
          <a
            href="/registracija"
            onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'dostignuca' })}
          >Registriraj se</a>
        {/if}
      </p>
    {/if}

    {#if nedavno.length > 0}
      <p class="nedavno" data-testid="dostignuca-nedavno">Nedavno otključano: {nedavno.map((d) => d.naziv).join(', ')}</p>
    {/if}

    {#if blizu.length > 0}
      <section class="blizu" aria-labelledby="dostignuca-blizu-naslov" data-testid="dostignuca-blizu">
        <h2 id="dostignuca-blizu-naslov">Blizu otključavanja</h2>
        <div class="mreza">
          {#each blizu as dostignuce (dostignuce.id)}
            <DostignuceKartica
              {dostignuce}
              trenutniNiz={trenutniNiz(dostignuce)}
              {jeGost}
              prikaziShare={dostignuce.razina > 0}
              javniIgracIdZaShare={jeGost ? null : profil.igracId}
            />
          {/each}
        </div>
      </section>
    {/if}

    <div class="filteri">
      <div class="filter-red" role="group" aria-label="Filter kategorije">
        <button type="button" class:aktivan={kategorija === 'sve'} onclick={() => (kategorija = 'sve')}>Sve kategorije</button>
        {#each KATEGORIJE_DOSTIGNUCA_REDOM as kljuc (kljuc)}
          <button type="button" class:aktivan={kategorija === kljuc} onclick={() => (kategorija = kljuc)}>
            {NAZIVI_KATEGORIJA_DOSTIGNUCA[kljuc]}
          </button>
        {/each}
      </div>
      <div class="filter-red" role="group" aria-label="Filter statusa">
        <button type="button" class:aktivan={status === 'sva'} onclick={() => (status = 'sva')}>Sva</button>
        <button type="button" class:aktivan={status === 'otkljucano'} onclick={() => (status = 'otkljucano')}>Otključano</button>
        <button type="button" class:aktivan={status === 'u_tijeku'} onclick={() => (status = 'u_tijeku')}>U tijeku</button>
        <button type="button" class:aktivan={status === 'zakljucano'} onclick={() => (status = 'zakljucano')}>Zaključano</button>
      </div>
      <label class="pretraga">
        <span>Pretraži po nazivu</span>
        <input type="search" bind:value={upit} maxlength="40" autocomplete="off" />
      </label>
    </div>

    {#if popis.length === 0}
      <p class="prazno" data-testid="dostignuca-prazno">Nema dostignuća u ovom filteru.</p>
    {:else}
      <div class="mreza" data-testid="dostignuca-popis">
        {#each popis as dostignuce (dostignuce.id)}
          <DostignuceKartica
            {dostignuce}
            trenutniNiz={trenutniNiz(dostignuce)}
            {jeGost}
            prikaziShare={dostignuce.razina > 0}
            javniIgracIdZaShare={jeGost ? null : profil.igracId}
          />
        {/each}
      </div>
    {/if}
  {/if}
</main>

<style>
  .dostignuca-stranica {
    padding: 24px 0 48px;
    display: grid;
    gap: 18px;
  }
  .naslov h1 {
    margin: 0 0 6px;
    font-family: var(--font-naslov);
  }
  .naslov p, .prazno, .nedavno, .gost-napomena { margin: 0; color: var(--boja-tekst-sekundarni); }
  .gost-napomena a { margin-left: 6px; }
  .sazetak {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .sazetak div { display: grid; gap: 4px; }
  .sazetak strong { font-family: var(--font-naslov); font-size: 1.35rem; color: var(--boja-isticanje-tekst); }
  .sazetak span { color: var(--boja-tekst-sekundarni); font-size: var(--tekst-sitni); }
  .filteri { display: grid; gap: 10px; }
  .filter-red { display: flex; flex-wrap: wrap; gap: 8px; }
  .filter-red button {
    min-height: 40px;
    padding: 8px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    cursor: pointer;
  }
  .filter-red button.aktivan {
    background: var(--boja-povrsina);
    border-color: var(--boja-obrub-jaci, var(--boja-obrub));
    font-weight: 700;
  }
  .pretraga { display: grid; gap: 6px; max-width: 320px; }
  .pretraga span { font-size: var(--tekst-sitni); color: var(--boja-tekst-sekundarni); }
  .pretraga input {
    min-height: 40px;
    padding: 8px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    font: inherit;
  }
  .mreza {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .blizu { display: grid; gap: 10px; }
  .blizu h2 { margin: 0; font-family: var(--font-naslov); font-size: 1.15rem; }
  .greska { color: var(--boja-akcent); }
  .ucitavanje { min-height: 180px; }

  @media (max-width: 999px) {
    .mreza { grid-template-columns: 1fr; }
  }
</style>
