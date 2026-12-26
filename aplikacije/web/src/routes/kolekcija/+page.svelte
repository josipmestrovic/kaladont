<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { BRZA_IGRA } from 'zajednicko';
  import { api, ApiGreska } from '$lib/api.js';
  import GumbPodijeli from '$lib/komponente/GumbPodijeli.svelte';
  import RazinaKolekcije from '$lib/komponente/RazinaKolekcije.svelte';
  import { dohvatiKolekcijuSazetak, type KolekcijaSazetak } from '$lib/komponente/kolekcija-sazetak.js';
  import { tekstDijeljenjaKolekcije } from '$lib/dijeljenje/indeks.js';
  import {
    DEBOUNCE_PRETRAGE_KOLEKCIJE_MS,
    KATEGORIJE_KOLEKCIJE_REDOM,
    NAZIVI_DULJINE_KOLEKCIJE,
    NAZIVI_KATEGORIJA_KOLEKCIJE,
    NAZIVI_RIJETKOSTI_KOLEKCIJE,
    NAZIVI_SORTA_KOLEKCIJE,
    jePraznaKolekcija,
    jePrekinutZahtjev,
    nazivVrsteKolekcije,
    oznakaRijetkosti,
    prikaziGostRegistracijuKolekcije,
    sastaviUpitStavkiKolekcije,
    tekstPraznogFiltera,
    type FilterDuljineKolekcije,
    type FilterKategorijeKolekcije,
    type FilterRijetkostiKolekcije,
    type SortKolekcije,
    type StavkaKolekcijePrikaz,
  } from '$lib/kolekcija-prikaz.js';
  import { imaStvarniNapredak } from '$lib/profil-prazan.js';
  import { osigurajProfil, stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import type { VlastitiProfil } from '$lib/komponente/profil/tipovi.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  interface NedavnaRijec {
    rijec: string;
    vrsta: string;
    otkljucano: string;
  }

  interface OdgovorStavki {
    ok: boolean;
    stavke: StavkaKolekcijePrikaz[];
    imaJos: boolean;
    sljedeciCursor: string | null;
    ukupnoFiltrirano: number;
  }

  let kategorija = $state<FilterKategorijeKolekcije>('sve');
  let rijetkost = $state<FilterRijetkostiKolekcije>('sve');
  let duljina = $state<FilterDuljineKolekcije>('sve');
  let sort = $state<SortKolekcije>('najnovije');
  let upit = $state('');
  let upitZaDohvat = $state('');
  let kolekcija = $state<KolekcijaSazetak | null>(null);
  let nedavno = $state<NedavnaRijec[]>([]);
  let stavke = $state<StavkaKolekcijePrikaz[]>([]);
  let cursor = $state<string | null>(null);
  let imaJos = $state(false);
  let dohvatUTijeku = $state(true);
  let dohvatStavkiUTijeku = $state(false);
  let greska = $state<string | null>(null);
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let abortStavki: AbortController | null = null;
  let zahtjevStavkiId = 0;
  let zahtjevSazetkaId = 0;

  const profil = $derived<VlastitiProfil | null>(
    stanjeProfila.potpun ? (stanjeProfila.profil as VlastitiProfil | null) : null,
  );
  const ucitava = $derived(dohvatUTijeku || (!kolekcija && !greska));
  const jeGost = $derived(profil?.vrsta === 'gost');
  const prazna = $derived(Boolean(kolekcija && jePraznaKolekcija(kolekcija.ukupnoOtkljucano)));
  const prikaziRegistraciju = $derived(
    Boolean(
      profil
      && prikaziGostRegistracijuKolekcije(jeGost, imaStvarniNapredak(profil), kolekcija?.ukupnoOtkljucano ?? 0),
    ),
  );
  const tekstShare = $derived.by(() => {
    if (!kolekcija || !profil || prazna) return '';
    return tekstDijeljenjaKolekcije({
      razina: kolekcija.kolekcionarskaRazina.naziv,
      brojRijeci: kolekcija.ukupnoOtkljucano,
      javniIgracId: jeGost ? null : profil.igracId,
    });
  });

  function ocistiDebounce() {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  }

  function naUpit(vrijednost: string) {
    upit = vrijednost;
    ocistiDebounce();
    debounceTimer = setTimeout(() => {
      upitZaDohvat = vrijednost;
      debounceTimer = null;
      void ucitajStavke({ reset: true });
    }, DEBOUNCE_PRETRAGE_KOLEKCIJE_MS);
  }

  async function ucitajStavke(opcije: { reset: boolean; ponoviBezCursora?: boolean }) {
    if (!kolekcija || prazna) return;
    abortStavki?.abort();
    const kontroler = new AbortController();
    abortStavki = kontroler;
    const id = ++zahtjevStavkiId;
    dohvatStavkiUTijeku = true;
    if (opcije.reset) {
      cursor = null;
      imaJos = false;
    }
    const upit = sastaviUpitStavkiKolekcije({
      kategorija,
      rijetkost,
      duljina,
      q: upitZaDohvat,
      sort,
      cursor: opcije.reset ? null : cursor,
    });
    try {
      const odgovor = await api<OdgovorStavki>(`/profil/kolekcija/stavke?${upit}`, { signal: kontroler.signal });
      if (id !== zahtjevStavkiId) return;
      stavke = opcije.reset ? odgovor.stavke : [...stavke, ...odgovor.stavke];
      imaJos = odgovor.imaJos;
      cursor = odgovor.sljedeciCursor;
      greska = null;
    } catch (e) {
      if (id !== zahtjevStavkiId || jePrekinutZahtjev(e) || kontroler.signal.aborted) return;
      if (e instanceof ApiGreska && e.status === 400 && !opcije.reset && !opcije.ponoviBezCursora) {
        cursor = null;
        await ucitajStavke({ reset: true, ponoviBezCursora: true });
        return;
      }
      greska = e instanceof Error ? e.message : 'Kolekciju nije moguće učitati.';
    } finally {
      if (id === zahtjevStavkiId) dohvatStavkiUTijeku = false;
    }
  }

  function ponistiDohvatStavki() {
    abortStavki?.abort();
    abortStavki = null;
    zahtjevStavkiId += 1;
    dohvatStavkiUTijeku = false;
  }

  async function ucitajSve() {
    const id = ++zahtjevSazetkaId;
    ponistiDohvatStavki();
    ocistiDebounce();
    upitZaDohvat = upit;
    dohvatUTijeku = true;
    greska = null;
    try {
      await osigurajProfil();
      const [sazetak, nedavne] = await Promise.all([
        dohvatiKolekcijuSazetak('/profil/kolekcija'),
        api<{ rijeci: NedavnaRijec[] }>('/profil/kolekcija/nedavno').catch(() => ({ rijeci: [] as NedavnaRijec[] })),
      ]);
      if (id !== zahtjevSazetkaId) return;
      kolekcija = sazetak;
      nedavno = nedavne.rijeci ?? [];
      if (!jePraznaKolekcija(sazetak.ukupnoOtkljucano)) {
        await ucitajStavke({ reset: true });
      } else {
        stavke = [];
      }
    } catch (e) {
      if (id !== zahtjevSazetkaId || jePrekinutZahtjev(e)) return;
      greska = e instanceof Error ? e.message : 'Kolekciju nije moguće učitati.';
    } finally {
      if (id === zahtjevSazetkaId) dohvatUTijeku = false;
    }
  }

  function promijeniFilter() {
    void ucitajStavke({ reset: true });
  }

  onMount(() => {
    void ucitajSve();
  });

  onDestroy(() => {
    ocistiDebounce();
    ponistiDohvatStavki();
    zahtjevSazetkaId += 1;
  });
</script>

<svelte:head>
  <title>Kolekcija riječi | Kaladont</title>
</svelte:head>

<main class="kolekcija-stranica">
  <header class="naslov">
    <h1>Kolekcija riječi</h1>
    <p>Pregled otključanih riječi, razine i puta do Legende rječnika.</p>
  </header>

  {#if ucitava}
    <section class="ucitavanje" role="status" aria-live="polite" aria-busy="true" data-testid="kolekcija-ucitavanje">
      <p>Učitavanje kolekcije…</p>
    </section>
  {:else if greska && !kolekcija}
    <section class="greska-blok" data-testid="kolekcija-greska">
      <p role="alert" class="greska">{greska}</p>
      <button type="button" data-testid="kolekcija-pokusaj-ponovno" onclick={() => void ucitajSve()}>
        Pokušaj ponovno
      </button>
    </section>
  {:else if kolekcija}
    <RazinaKolekcije {kolekcija} prikaziCilj />

    {#if jeGost}
      <p class="gost-napomena" data-testid="kolekcija-gost-napomena">
        Napredak gosta ostaje na ovom uređaju. Registracijom isti identitet postaje račun i vrijedi i na drugim uređajima.
        {#if prikaziRegistraciju}
          <a
            href="/registracija"
            onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'kolekcija' })}
          >Registriraj se</a>
        {/if}
      </p>
    {/if}

    {#if prazna}
      <section class="prazan" data-testid="kolekcija-prazan">
        <h2>Kolekcija je još prazna</h2>
        <p>Riječi se skupljaju kad odigraš novu lemu u Brzoj igri, Treningu, privatnoj sobi ili Izazovu.</p>
        <div class="prazan-akcije">
          <a class="cta" href={BRZA_IGRA.putanja}>Odigraj prvu igru</a>
          <a href="/trening">Probaj trening</a>
        </div>
      </section>
    {:else}
      {#if tekstShare}
        <div class="share-red">
          <GumbPodijeli
            tekst={tekstShare}
            vrsta="kolekcija"
            izvor="kolekcija"
            natpis="Podijeli"
            ariaNatpis="Podijeli kolekciju riječi"
            testId="gumb-podijeli-kolekcija"
          />
        </div>
      {/if}

      {#if nedavno.length > 0}
        <section class="nedavno" aria-labelledby="kolekcija-nedavno-naslov" data-testid="kolekcija-nedavno">
          <h2 id="kolekcija-nedavno-naslov">Nedavno otključano</h2>
          <ul>
            {#each nedavno as stavka, indeks (`${stavka.rijec}-${indeks}`)}
              <li>
                <strong>{stavka.rijec}</strong>
                <small>{nazivVrsteKolekcije(stavka.vrsta)}</small>
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      <div class="filteri">
        <div class="filter-red" role="group" aria-label="Filter vrste riječi">
          {#each KATEGORIJE_KOLEKCIJE_REDOM as kljuc (kljuc)}
            <button
              type="button"
              class={{ aktivan: kategorija === kljuc }}
              aria-pressed={kategorija === kljuc}
              onclick={() => {
                kategorija = kljuc;
                promijeniFilter();
              }}
            >{NAZIVI_KATEGORIJA_KOLEKCIJE[kljuc]}</button>
          {/each}
        </div>
        <div class="filter-red" role="group" aria-label="Filter rijetkosti">
          {#each Object.entries(NAZIVI_RIJETKOSTI_KOLEKCIJE) as [kljuc, naziv] (kljuc)}
            <button
              type="button"
              class={{ aktivan: rijetkost === kljuc }}
              aria-pressed={rijetkost === kljuc}
              onclick={() => {
                rijetkost = kljuc as FilterRijetkostiKolekcije;
                promijeniFilter();
              }}
            >{naziv}</button>
          {/each}
        </div>
        <div class="filter-red" role="group" aria-label="Filter duljine">
          {#each Object.entries(NAZIVI_DULJINE_KOLEKCIJE) as [kljuc, naziv] (kljuc)}
            <button
              type="button"
              class={{ aktivan: duljina === kljuc }}
              aria-pressed={duljina === kljuc}
              onclick={() => {
                duljina = kljuc as FilterDuljineKolekcije;
                promijeniFilter();
              }}
            >{naziv}</button>
          {/each}
        </div>
        <div class="filter-red" role="group" aria-label="Sortiranje kolekcije">
          {#each Object.entries(NAZIVI_SORTA_KOLEKCIJE) as [kljuc, naziv] (kljuc)}
            <button
              type="button"
              class={{ aktivan: sort === kljuc }}
              aria-pressed={sort === kljuc}
              onclick={() => {
                sort = kljuc as SortKolekcije;
                promijeniFilter();
              }}
            >{naziv}</button>
          {/each}
        </div>
        <label class="pretraga">
          <span>Pretraži riječi</span>
          <input
            type="search"
            value={upit}
            maxlength="40"
            autocomplete="off"
            oninput={(dogadjaj) => naUpit(dogadjaj.currentTarget.value)}
          />
        </label>
      </div>

      {#if greska}
        <section class="greska-blok" data-testid="kolekcija-greska">
          <p role="alert" class="greska">{greska}</p>
          <button type="button" data-testid="kolekcija-pokusaj-ponovno" onclick={() => void ucitajSve()}>
            Pokušaj ponovno
          </button>
        </section>
      {:else if stavke.length === 0 && !dohvatStavkiUTijeku}
        <p class="prazno" data-testid="kolekcija-prazan-filter">{tekstPraznogFiltera()}</p>
      {:else}
        <ul class="popis" data-testid="kolekcija-popis">
          {#each stavke as stavka (stavka.kljuc)}
            <li class={{ novo: stavka.novo, rijetka: Boolean(stavka.rijetkost) }}>
              <span class="rijec">{stavka.rijec}</span>
              <span class="meta">{nazivVrsteKolekcije(stavka.vrsta)}</span>
              {#if stavka.novo}<span class="oznaka">Novo</span>{/if}
              {#if oznakaRijetkosti(stavka.rijetkost)}
                <span class="oznaka">{oznakaRijetkosti(stavka.rijetkost)}</span>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}

      {#if imaJos}
        <button
          type="button"
          class="jos"
          disabled={dohvatStavkiUTijeku}
          onclick={() => void ucitajStavke({ reset: false })}
        >Učitaj još</button>
      {/if}
    {/if}
  {/if}
</main>

<style>
  .kolekcija-stranica {
    padding: 24px 0 48px;
    display: grid;
    gap: 18px;
  }
  .naslov h1 {
    margin: 0 0 6px;
    font-family: var(--font-naslov);
  }
  .naslov p, .prazno, .gost-napomena { margin: 0; color: var(--boja-tekst-sekundarni); }
  .gost-napomena a { margin-left: 6px; }
  .filteri { display: grid; gap: 10px; }
  .filter-red { display: flex; flex-wrap: wrap; gap: 8px; }
  .filter-red button, .jos, .greska-blok button, .prazan-akcije a {
    min-height: 40px;
    padding: 8px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    cursor: pointer;
    text-decoration: none;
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
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    font: inherit;
  }
  .popis, .nedavno ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 8px;
  }
  .popis li, .nedavno li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 10px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina-2);
  }
  .popis li.novo, .popis li.rijetka {
    border-color: var(--boja-obrub-jaci, var(--boja-obrub));
  }
  .rijec { font-weight: 700; min-width: 0; overflow-wrap: anywhere; }
  .meta, .nedavno small { color: var(--boja-tekst-sekundarni); font-size: var(--tekst-sitni); }
  .oznaka {
    font-size: var(--tekst-sitni);
    font-weight: 700;
    color: var(--boja-isticanje-tekst);
  }
  .nedavno { display: grid; gap: 10px; }
  .nedavno h2, .prazan h2 { margin: 0; font-family: var(--font-naslov); font-size: 1.15rem; }
  .prazan { display: grid; gap: 10px; }
  .prazan p { margin: 0; color: var(--boja-tekst-sekundarni); }
  .prazan-akcije { display: flex; flex-wrap: wrap; gap: 10px; }
  .prazan-akcije .cta {
    background: var(--boja-isticanje-slova);
    color: var(--boja-tekst-na-isticanju, var(--boja-tekst-osnovni));
    font-weight: 700;
  }
  .greska { color: var(--boja-poraz-tekst); }
  .greska-blok { display: grid; gap: 10px; justify-items: start; }
  .ucitavanje { min-height: 180px; }
  .share-red { display: flex; justify-content: flex-start; }
  .jos { justify-self: start; }
</style>
