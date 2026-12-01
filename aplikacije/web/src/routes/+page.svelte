<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { afterNavigate, goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { BROJ_AKTIVNIH_IZAZOVA } from 'zajednicko';
  import { NAJNOVIJE_IZDANJE } from '$lib/izdanja.js';
  import { zagrijGameplayZvukove } from '$lib/audio-manager.js';
  import { putanjaBrzeIgre } from '$lib/igraj-rute.js';
  import { postaviNamjeruUlaskaURed } from '$lib/namjera-ulaska-u-red.js';
  import { stvoriPraceneUlaze } from '$lib/animacije/praceni-ulazi.js';
  import {
    defaultOpisIzazova,
    type PrikazIzazovaKartice,
  } from '$lib/naslovnica-izazovi.js';
  import BrzePostavke from '$lib/komponente/BrzePostavke.svelte';
  import NaslovnicaNapredak from '$lib/komponente/NaslovnicaNapredak.svelte';
  import SeoGlava from '$lib/komponente/SeoGlava.svelte';
  import {
    ariaBadgaDostignuca,
    labelaZvjezdicaDostignuca,
    MAKSIMALNO_ZVJEZDICA_NASLOVNICA,
    natpisBadgaDostignuca,
    type PrikazZvjezdicaDostignuca,
  } from '$lib/naslovnica-dostignuca.js';
  import {
    ariaBadgaMisija,
    jedinicaAktivnihMisija,
    natpisBadgaMisija,
    type PrikazAktivnihMisija,
  } from '$lib/naslovnica-misije.js';
  import { spojiSazetakNaBadgee } from '$lib/naslovnica-sazetak-ui.js';
  import type { TekstSazetkaLjestvice } from '$lib/naslovnica-ljestvice.js';
  import {
    NASLOVNICA_SEO_DESCRIPTION,
    NASLOVNICA_SEO_TITLE,
    naslovnicaJsonLd,
  } from '$lib/seo.js';
  import { stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import {
    dohvatiStanjeNaslovnice,
    invalidirajNaslovnicaSazetak,
    osigurajNaslovnicaSazetak,
  } from '$lib/stanje-naslovnica.svelte.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  const naslovnica = dohvatiStanjeNaslovnice();
  const prazneMisije: PrikazAktivnihMisija = {
    dnevneAktivne: 0,
    tjedneAktivne: 0,
    ukupnoAktivnih: 0,
  };
  // Gost: null = nema misija. Registriran + null = pad podservisa — zadrži zadnji prikaz.
  let zadnjeMisijeRegistriranog = $state<PrikazAktivnihMisija>(prazneMisije);
  $effect(() => {
    const misije = naslovnica.misije;
    if (!misije || naslovnica.sazetak?.profil.vrsta === 'gost') return;
    zadnjeMisijeRegistriranog = {
      dnevneAktivne: misije.dnevneAktivne,
      tjedneAktivne: misije.tjedneAktivne,
      ukupnoAktivnih: misije.ukupnoAktivnih,
    };
  });
  const misijeAktivne = $derived(
    naslovnica.misije
      ? {
          dnevneAktivne: naslovnica.misije.dnevneAktivne,
          tjedneAktivne: naslovnica.misije.tjedneAktivne,
          ukupnoAktivnih: naslovnica.misije.ukupnoAktivnih,
        }
      : naslovnica.sazetak?.profil.vrsta === 'gost'
        ? prazneMisije
        : zadnjeMisijeRegistriranog,
  );
  const misijeBadge = $derived(natpisBadgaMisija(misijeAktivne));
  const misijeBroj = $derived(misijeAktivne.ukupnoAktivnih);
  const misijeJedinica = $derived(jedinicaAktivnihMisija(misijeBroj));
  const misijeAria = $derived(ariaBadgaMisija(misijeAktivne));
  const godinaCopyright = new Date().getFullYear();

  const FOCUS_REFRESH_MS = 45_000;
  let zadnjiFocusRefresh = 0;
  let izazoviPrikaz = $state<PrikazIzazovaKartice>({
    vrsta: 'default',
    opis: defaultOpisIzazova(BROJ_AKTIVNIH_IZAZOVA),
  });
  let ljestviceTekst = $state<TekstSazetkaLjestvice | null>(null);
  let brojRijeciKolekcije = $state<number | null>(null);
  let dostignucaZvjezdice = $state<PrikazZvjezdicaDostignuca>({
    ukupno: 0,
    maksimalno: MAKSIMALNO_ZVJEZDICA_NASLOVNICA,
  });
  const kolekcijaBrojTekst = $derived(
    brojRijeciKolekcije === null ? '…' : String(brojRijeciKolekcije),
  );
  const kolekcijaJedinica = $derived(
    brojRijeciKolekcije === null ? null : brojRijeciKolekcije === 1 ? 'riječ' : 'riječi',
  );
  const kolekcijaBrojLabela = $derived(
    kolekcijaJedinica === null ? kolekcijaBrojTekst : `${kolekcijaBrojTekst} ${kolekcijaJedinica}`,
  );
  const kolekcijaAria = $derived(
    brojRijeciKolekcije === null ? 'Kolekcija' : `Kolekcija, ${kolekcijaBrojLabela}`,
  );
  const dostignucaBrojTekst = $derived(natpisBadgaDostignuca(dostignucaZvjezdice));
  const dostignucaTooltip = $derived(labelaZvjezdicaDostignuca(dostignucaZvjezdice));
  const dostignucaAria = $derived(ariaBadgaDostignuca(dostignucaZvjezdice));
  const jeGost = $derived(
    stanjeProfila.status === 'spreman' && stanjeProfila.profil?.vrsta === 'gost',
  );

  function idiUBrzuIgru(opcije: { izQueryja?: boolean } = {}) {
    if (!opcije.izQueryja) {
      zabiljeziUmamiDogadjaj('mod-klik', { mod: 'brza_igra', izvor: 'naslovnica' });
    }
    zagrijGameplayZvukove();
    postaviNamjeruUlaskaURed();
    // #208: iz ?igraj=1 zamijeni history zapis — Back ne smije ponoviti deep-link matchmaking.
    void goto(putanjaBrzeIgre(), opcije.izQueryja ? { replaceState: true } : undefined);
  }

  function naTreningKlik() {
    zabiljeziUmamiDogadjaj('mod-klik', { mod: 'trening', izvor: 'naslovnica' });
    zagrijGameplayZvukove();
  }

  function primijeniSazetakNaUi() {
    const sazetak = naslovnica.sazetak;
    if (!sazetak) return;
    const spojeno = spojiSazetakNaBadgee(
      { izazoviPrikaz, brojRijeciKolekcije, dostignucaZvjezdice, ljestviceTekst },
      sazetak,
    );
    izazoviPrikaz = spojeno.izazoviPrikaz;
    brojRijeciKolekcije = spojeno.brojRijeciKolekcije;
    dostignucaZvjezdice = spojeno.dostignucaZvjezdice;
    ljestviceTekst = spojeno.ljestviceTekst;
  }

  function resetirajBadgee() {
    izazoviPrikaz = { vrsta: 'default', opis: defaultOpisIzazova(BROJ_AKTIVNIH_IZAZOVA) };
    brojRijeciKolekcije = null;
    dostignucaZvjezdice = {
      ukupno: 0,
      maksimalno: MAKSIMALNO_ZVJEZDICA_NASLOVNICA,
    };
    ljestviceTekst = null;
    zadnjeMisijeRegistriranog = prazneMisije;
  }

  async function osvjeziNaslovnicu(opcije: { forsaj?: boolean } = {}) {
    await osigurajNaslovnicaSazetak({ forsaj: opcije.forsaj });
    if (naslovnica.status === 'spreman' || naslovnica.status === 'greska') {
      primijeniSazetakNaUi();
    }
  }

  let igrajQueryPotrosen = false;
  let profilRedEl: HTMLDivElement | undefined = $state();
  let glavnaNavEl: HTMLElement | undefined = $state();
  let sporedniRedEl: HTMLDivElement | undefined = $state();
  let brzePostavkeEl: HTMLDivElement | undefined = $state();
  const ulaziNaslovnice = stvoriPraceneUlaze();
  let ulazPotrosen = false;

  function ocistiSveUlaze() {
    ulaziNaslovnice.ocistiSve();
  }

  /**
   * Motion Lab: klase ulaza su u markupu (SSR / remount) da animacija krene
   * prije prvog rest-paint flasha. Helper samo veže cleanup (end / motion-off).
   */
  async function pokreniUlazNaslovnice() {
    if (ulazPotrosen) return;
    ulazPotrosen = true;
    await tick();
    ocistiSveUlaze();

    const vezi = (el: HTMLElement | null | undefined, klasa: string, imeAnimacije: string) => {
      if (!el) return;
      ulaziNaslovnice.pokreni(el, { klasa, imeAnimacije });
    };

    vezi(profilRedEl, 'naslovnica-ulaz-profil', 'naslovnica-ulaz-profil-kf');

    glavnaNavEl
      ?.querySelectorAll<HTMLElement>('.navigacijska-stavka__ulaz.naslovnica-kartica-ulaz')
      .forEach((ulaz) => {
        vezi(ulaz, 'naslovnica-kartica-ulaz', 'naslovnica-kartica-ulaz');
      });

    vezi(sporedniRedEl, 'naslovnica-ulaz-sporedni', 'naslovnica-ulaz-sporedni-kf');

    if (brzePostavkeEl && window.matchMedia('(min-width: 700px)').matches) {
      vezi(brzePostavkeEl, 'naslovnica-ulaz-fade', 'naslovnica-ulaz-fade-kf');
    }
  }

  function pokreniIgrajQueryAkoTreba() {
    if (igrajQueryPotrosen) return;
    if ($page.url.pathname !== '/') return;
    if ($page.url.searchParams.get('igraj') !== '1') return;
    igrajQueryPotrosen = true;
    idiUBrzuIgru({ izQueryja: true });
  }

  afterNavigate(({ from, to }) => {
    if (!to || to.url.pathname !== '/') return;
    // Povratak na `/` iz druge rute — forsaj da badgei nisu zastarjeli (npr. nakon prijave).
    if (from && from.url.pathname !== '/') {
      void osvjeziNaslovnicu({ forsaj: true });
    }
    // SPA povratak — jedan ulaz (hard load / refresh ide kroz onMount).
    if (from) void pokreniUlazNaslovnice();
    // ?igraj=1 i nakon klijentske navigacije na naslovnicu.
    pokreniIgrajQueryAkoTreba();
  });

  onDestroy(() => {
    ocistiSveUlaze();
  });

  onMount(() => {
    // Prvi dolazak / refresh: ulaz bez SSR klase (nema flasha, sadržaj ostaje vidljiv).
    void pokreniUlazNaslovnice();
    // ?igraj=1 → izravno Troboj / Brza igra (bez modala).
    pokreniIgrajQueryAkoTreba();

    const naIdentitet = () => {
      invalidirajNaslovnicaSazetak();
      resetirajBadgee();
      void osvjeziNaslovnicu({ forsaj: true });
    };
    window.addEventListener('kaladont:identitet-promijenjen', naIdentitet);

    const naVidljivost = () => {
      if (document.visibilityState !== 'visible') return;
      if ($page.url.pathname !== '/') return;
      const sada = Date.now();
      if (sada - zadnjiFocusRefresh < FOCUS_REFRESH_MS) return;
      zadnjiFocusRefresh = sada;
      void osvjeziNaslovnicu({ forsaj: true });
    };
    document.addEventListener('visibilitychange', naVidljivost);

    // Jedan GET /naslovnica/sazetak — dijeli se s Headerom (dedup in-flight).
    void osvjeziNaslovnicu();

    return () => {
      window.removeEventListener('kaladont:identitet-promijenjen', naIdentitet);
      document.removeEventListener('visibilitychange', naVidljivost);
    };
  });
</script>

<SeoGlava
  title={NASLOVNICA_SEO_TITLE}
  description={NASLOVNICA_SEO_DESCRIPTION}
  putanja="/"
  jsonLd={naslovnicaJsonLd()}
/>

<main class="landing">
  <section class="izbornik" aria-labelledby="naslov-kaladont">
    <div class="navigacijski-blok">
      <div class="profil-red naslovnica-ulaz-profil" bind:this={profilRedEl}>
        <NaslovnicaNapredak />
      </div>
      <nav class="glavna-navigacija" aria-label="Glavna navigacija" bind:this={glavnaNavEl}>
        <button
          type="button"
          class="navigacijska-stavka primarna"
          aria-labelledby="naslov-brza-igra"
          aria-describedby="opis-brza-igra napomena-brza-igra{jeGost ? ' gost-napomena-brza-igra' : ''}"
          data-testid="naslovnica-brza-igra"
          onclick={() => idiUBrzuIgru()}
        >
          <span class="navigacijska-stavka__ulaz naslovnica-kartica-ulaz" style="--anim-indeks: 0">
            <span class="navigacijska-stavka__vizual">
              <span class="stavka-sadrzaj">
                <img
                  class="stavka-ikona stavka-ikona--primarna"
                  src="/ikone/33-dnk-brzina.webp"
                  alt=""
                  width="86"
                  height="86"
                />
                <span class="stavka-tekst">
                  <strong id="naslov-brza-igra">Brza igra</strong>
                  <small id="opis-brza-igra">Igraj online u troje.</small>
                  <small id="napomena-brza-igra" class="stavka-napomena"
                    >Ako nema igrača, pridružit će se botovi.</small
                  >
                </span>
              </span>
              <span class="primarna-akcija">
                <span class="cta" aria-hidden="true">
                  <svg class="cta-play" viewBox="0 0 12 14" width="16" height="18" aria-hidden="true">
                    <path fill="currentColor" d="M1 1.2v11.6L11 7 1 1.2Z" />
                  </svg>
                  Igraj odmah
                </span>
                {#if jeGost}
                  <small
                    id="gost-napomena-brza-igra"
                    class="stavka-napomena stavka-napomena--gost"
                    data-testid="naslovnica-brza-igra-gost-napomena"
                    >Besplatno · Bez registracije</small
                  >
                {/if}
              </span>
            </span>
          </span>
        </button>

        <a
          href="/izazovi"
          class="navigacijska-stavka"
          aria-labelledby="naslov-izazovi"
          aria-describedby="opis-izazovi{izazoviPrikaz.vrsta === 'napredak' ? ' broj-izazovi' : ''}"
          data-testid="naslovnica-izazovi"
          onclick={() => zabiljeziUmamiDogadjaj('mod-klik', { mod: 'izazovi', izvor: 'naslovnica' })}
        >
          <span class="navigacijska-stavka__ulaz naslovnica-kartica-ulaz" style="--anim-indeks: 1">
            <span class="navigacijska-stavka__vizual">
              <span class="stavka-sadrzaj">
                <img class="stavka-ikona" src="/ikone/06-trofej.webp" alt="" width="58" height="58" />
                <span class="stavka-tekst">
                  <strong id="naslov-izazovi">Izazovi</strong>
                  <small id="opis-izazovi">{izazoviPrikaz.opis}</small>
                  {#if izazoviPrikaz.vrsta === 'napredak'}
                    <span class="izazovi-napredak">
                      <span
                        class="izazovi-napredak__traka"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={izazoviPrikaz.ukupno}
                        aria-valuenow={izazoviPrikaz.zavrseno}
                        aria-labelledby="broj-izazovi"
                      >
                        <span style={`width: ${izazoviPrikaz.postotak}%`}></span>
                      </span>
                      <span id="broj-izazovi" class="izazovi-napredak__broj">
                        {izazoviPrikaz.zavrseno} / {izazoviPrikaz.ukupno} završenih izazova
                      </span>
                    </span>
                  {/if}
                </span>
              </span>
              <span class="strelica" aria-hidden="true">›</span>
            </span>
          </span>
        </a>

        <a
          href="/trening"
          class="navigacijska-stavka"
          aria-labelledby="naslov-trening"
          aria-describedby="opis-trening"
          data-testid="naslovnica-trening"
          onclick={naTreningKlik}
        >
          <span class="navigacijska-stavka__ulaz naslovnica-kartica-ulaz" style="--anim-indeks: 2">
            <span class="navigacijska-stavka__vizual">
              <span class="stavka-sadrzaj">
                <img class="stavka-ikona" src="/ikone/67-zagrijavanje-bot.webp" alt="" width="58" height="58" />
                <span class="stavka-tekst">
                  <strong id="naslov-trening">Trening</strong>
                  <small id="opis-trening">Vježbaj protiv botova i biraj si težinu.</small>
                </span>
              </span>
              <span class="strelica" aria-hidden="true">›</span>
            </span>
          </span>
        </a>

        <a
          href="/soba/kreiraj"
          class="navigacijska-stavka privatna"
          aria-labelledby="naslov-privatna"
          aria-describedby="opis-privatna"
          data-testid="naslovnica-privatna-soba"
          onclick={() => zabiljeziUmamiDogadjaj('mod-klik', { mod: 'privatna_soba', izvor: 'naslovnica' })}
        >
          <span class="navigacijska-stavka__ulaz naslovnica-kartica-ulaz" style="--anim-indeks: 3">
            <span class="navigacijska-stavka__vizual">
              <span class="stavka-sadrzaj">
                <img class="stavka-ikona" src="/ikone/18-privatna-soba.webp" alt="" width="58" height="58" />
                <span class="stavka-tekst">
                  <strong id="naslov-privatna">Privatna soba</strong>
                  <small id="opis-privatna">Pozovi ekipu i igrajte po svojim pravilima.</small>
                </span>
              </span>
              <span class="strelica" aria-hidden="true">›</span>
            </span>
          </span>
        </a>

        <a
          href={ljestviceTekst?.href ?? '/ljestvice'}
          class="navigacijska-stavka"
          aria-labelledby="naslov-ljestvice"
          aria-describedby="opis-ljestvice"
          data-testid="naslovnica-ljestvice"
          onclick={() =>
            zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'ljestvice', izvor: 'naslovnica' })}
        >
          <span class="navigacijska-stavka__ulaz naslovnica-kartica-ulaz" style="--anim-indeks: 4">
            <span class="navigacijska-stavka__vizual">
              <span class="stavka-sadrzaj">
                <img class="stavka-ikona" src="/ikone/09-ljestvice.webp" alt="" width="58" height="58" />
                <span class="stavka-tekst">
                  <strong id="naslov-ljestvice">Ljestvice</strong>
                  <small id="opis-ljestvice" data-testid="naslovnica-ljestvice-status">
                    {#if ljestviceTekst}
                      <span class="ljestvice-rang">{ljestviceTekst.rang}</span>{ljestviceTekst.ostatak}
                    {:else}
                      Usporedi se s najboljim igračima!
                    {/if}
                  </small>
                  {#if ljestviceTekst}
                    <span class="sr-only">{ljestviceTekst.aria}</span>
                  {/if}
                </span>
              </span>
              <span class="strelica" aria-hidden="true">›</span>
            </span>
          </span>
        </a>
      </nav>

      <div class="sporedni-red naslovnica-ulaz-sporedni" style="--anim-indeks: 4" bind:this={sporedniRedEl}>
        <nav class="sporedna-navigacija" aria-label="Napredak i pomoć">
          <a
            href="/misije"
            class="sporedni-precac"
            data-testid="naslovnica-misije"
            aria-label={`Misije, ${misijeAria}`}
            onclick={() =>
              zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'misije', izvor: 'naslovnica' })}
          >
            <span class="sporedni-precac__vizual">
              <span class="sporedni-precac__ikona">
                <img src="/ikone/62-misije.webp" alt="" width="48" height="48" />
                {#if misijeBadge}
                  <span class="sporedni-precac__badge" data-testid="naslovnica-misije-badge" aria-hidden="true"
                    >{misijeBadge}</span
                  >
                {/if}
              </span>
              <span class="sporedni-precac__tekst">
                <span class="sporedni-precac__naslov">Misije</span>
                <span class="sporedni-precac__statistika">
                  <small class="sporedni-precac__podnaslov" data-testid="naslovnica-misije-labela">
                    <span class="sporedni-precac__broj">{misijeBroj}</span>{' '}
                    <span class="sporedni-precac__jedinica">{misijeJedinica}</span>
                  </small>
                </span>
              </span>
            </span>
          </a>
          <a
            href="/profil#rijeci"
            class="sporedni-precac"
            data-testid="naslovnica-kolekcija"
            aria-label={kolekcijaAria}
            onclick={() =>
              zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'kolekcija', izvor: 'naslovnica' })}
          >
            <span class="sporedni-precac__vizual">
              <span class="sporedni-precac__ikona">
                <img src="/ikone/08-pravila.webp" alt="" width="48" height="48" />
              </span>
              <span class="sporedni-precac__tekst">
                <span class="sporedni-precac__naslov">Kolekcija</span>
                <span class="sporedni-precac__statistika">
                  <small class="sporedni-precac__podnaslov" data-testid="naslovnica-kolekcija-labela">
                    <span class="sporedni-precac__broj">{kolekcijaBrojTekst}</span>{#if kolekcijaJedinica}
                      {' '}
                      <span class="sporedni-precac__jedinica">{kolekcijaJedinica}</span>
                    {/if}
                  </small>
                </span>
              </span>
            </span>
          </a>
          <a
            href="/profil#dostignuca"
            class="sporedni-precac"
            data-testid="naslovnica-dostignuca"
            aria-label={`Dostignuća, ${dostignucaAria}`}
            title={dostignucaTooltip}
            onclick={() =>
              zabiljeziUmamiDogadjaj('navigacija-klik', {
                odrediste: 'dostignuca',
                izvor: 'naslovnica',
              })}
          >
            <span class="sporedni-precac__vizual">
              <span class="sporedni-precac__ikona">
                <img src="/ikone/27-zvjezdica-puna.webp" alt="" width="48" height="48" />
              </span>
              <span class="sporedni-precac__tekst">
                <span class="sporedni-precac__naslov">Dostignuća</span>
                <span class="sporedni-precac__statistika">
                  <small class="sporedni-precac__podnaslov" data-testid="naslovnica-dostignuca-labela">
                    <span class="sporedni-precac__broj">{dostignucaBrojTekst}</span>
                  </small>
                </span>
              </span>
            </span>
          </a>
        </nav>
      </div>

      <div class="brze-postavke-blok naslovnica-ulaz-fade" style="--anim-indeks: 4" bind:this={brzePostavkeEl}>
        <BrzePostavke />
      </div>
    </div>
  </section>
  <div class="landing-prostor landing-prostor--dolje" aria-hidden="true"></div>

  <footer class="landing-footer">
    <p class="podnozje-red">
      <span class="podnozje-lijevo">
        {#if NAJNOVIJE_IZDANJE}
          <span class="zadnje-azuriranje">
            Ažurirano
            <time datetime={NAJNOVIJE_IZDANJE.objavljeno}>{NAJNOVIJE_IZDANJE.datumHr}</time>
            <span class="razdjelnik" aria-hidden="true">·</span>
            <a
              class="sto-je-novo"
              href="/novosti"
              onclick={() =>
                zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'novosti', izvor: 'footer' })}
            >Što je novo?</a>
          </span>
        {/if}
      </span>
      <span class="copyright">© {godinaCopyright} Kaladont</span>
      <span class="podnozje-desno">
        <a href="/uvjeti">Uvjeti</a>
        <span class="razdjelnik" aria-hidden="true">·</span>
        <a href="/privatnost">Privatnost</a>
      </span>
    </p>
  </footer>
</main>

<style>
  /* Centriran landing; naslov (h1) je u Headeru kao logo (absolute overlay). */
  .landing {
    /* Visina absolute headera + željeni razmak do profila. */
    --header-clearance: 52px;
    --razmak-header-profil: 20px;
    --landing-padding-dolje: clamp(8px, 2.2dvh, 32px);
    --razmak-stavki: 12px;
    --font-stavke: clamp(16px, 2.6dvh, 20px);
    --font-opisa: 18px;
    --padding-stavke: 16px;
    --razmak-naslov-opis: 6px;
    --radijus-stavke: 16px;
    --ikona-sporedna: 43px;
    --ikona-primarna: 72px;
    --font-brza-igra: 24px;
    --sirina-grida: 980px;
    --sjena-stavke: 0 1px 4px rgb(0 0 0 / 18%);
    --sjena-stavke-hover: 0 4px 14px rgb(0 0 0 / 22%);

    position: relative;
    isolation: isolate;
    width: 100%;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    min-height: 100vh;
    min-height: 100dvh;
    padding-top: calc(var(--header-clearance) + var(--razmak-header-profil));
    padding-bottom: var(--landing-padding-dolje);
    padding-inline: 16px;
  }

  /* Donji spacer: footer na dnu kad sadržaj stane; bez gornjeg flex zraka. */
  .landing-prostor {
    flex: 1 1 0;
    min-height: 8px;
    width: 100%;
    pointer-events: none;
  }

  .izbornik {
    position: relative;
    z-index: 1;
    flex: 0 0 auto;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    align-items: center;
    gap: 16px;
    width: min(100%, var(--sirina-grida));
    min-width: 0;
    max-width: 100%;
    text-align: center;
  }

  .navigacijski-blok {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
    min-width: 0;
    width: 100%;
  }

  .profil-red {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-width: 0;
  }

  .brze-postavke-blok {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    width: 100%;
    min-width: 0;
    padding-top: 10px;
    border-top: 1px solid color-mix(in srgb, var(--boja-tekst-sekundarni) 24%, transparent);
  }

  .glavna-navigacija {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--razmak-stavki);
    width: 100%;
    min-width: 0;
  }

  /*
   * Motion Lab (samo naslovnica): hitbox ostaje na .navigacijska-stavka,
   * transform/opacity/sjena žive na .navigacijska-stavka__vizual.
   */
  .landing {
    --naslovnica-ulaz-trajanje: 440ms;
    --naslovnica-ulaz-ease: cubic-bezier(0.22, 1, 0.36, 1);
    --naslovnica-stagger-korak: 60ms;
    --naslovnica-stagger-max: 240ms;
    --naslovnica-hover-trajanje: 280ms;
    --naslovnica-press-down: 90ms;
    --naslovnica-press-up: 200ms;
  }

  @media (max-width: 699px) {
    .landing {
      --naslovnica-stagger-korak: 40ms;
      --naslovnica-ulaz-trajanje: 400ms;
    }
  }

  @keyframes naslovnica-kartica-ulaz {
    0% {
      opacity: 0.4;
      transform: translateY(18px) scale(0.97);
    }
    75% {
      opacity: 1;
      transform: translateY(-2px) scale(1.01);
    }
    100% {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @keyframes naslovnica-ulaz-profil-kf {
    from {
      opacity: 0.55;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes naslovnica-ulaz-sporedni-kf {
    from {
      opacity: 0.45;
      transform: translateY(12px) scale(0.985);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  @keyframes naslovnica-ulaz-fade-kf {
    from {
      opacity: 0.5;
    }
    to {
      opacity: 1;
    }
  }

  .navigacijska-stavka {
    position: relative;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    display: block;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--boja-plocica-tekst);
    font: inherit;
    text-decoration: none;
    cursor: pointer;
    /* Hitbox ne prima transform — izbjegava globalni a:hover opacity feedback. */
    opacity: 1;
  }

  /* Ulaz/hover lift odvojen od press transforma na __vizual. */
  .navigacijska-stavka__ulaz {
    display: block;
    width: 100%;
    min-width: 0;
    transform-origin: center bottom;
    transition: transform var(--naslovnica-press-up) var(--naslovnica-ulaz-ease);
  }

  .navigacijska-stavka__vizual {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-width: 0;
    padding: var(--padding-stavke);
    border: 1px solid var(--boja-plocica-obrub);
    border-radius: var(--radijus-stavke);
    background: var(--boja-plocica);
    box-shadow: var(--sjena-stavke);
    transform-origin: center bottom;
    transition:
      transform var(--naslovnica-press-up) var(--naslovnica-ulaz-ease),
      border-color var(--anim-trajanje-slide) ease,
      box-shadow var(--naslovnica-press-up) var(--naslovnica-ulaz-ease);
  }

  .stavka-sadrzaj {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    gap: 12px;
    min-width: 0;
    text-align: left;
  }

  .stavka-ikona {
    display: block;
    width: var(--ikona-sporedna);
    height: var(--ikona-sporedna);
    object-fit: contain;
    flex-shrink: 0;
    transform-origin: center center;
    transition: transform var(--naslovnica-hover-trajanje) var(--naslovnica-ulaz-ease);
  }

  .stavka-ikona--primarna {
    width: var(--ikona-primarna);
    height: var(--ikona-primarna);
  }

  .stavka-tekst {
    display: grid;
    gap: var(--razmak-naslov-opis);
    min-width: 0;
  }

  .stavka-tekst strong {
    font-family: var(--font-naslov);
    font-size: var(--font-stavke);
    font-weight: 700;
    line-height: 1.15;
  }

  .ljestvice-rang {
    color: var(--boja-crvena);
    font-weight: 700;
  }

  .stavka-tekst small {
    color: color-mix(in srgb, var(--boja-plocica-tekst) 72%, transparent);
    font-family: var(--font-tijelo);
    font-size: var(--font-opisa);
    font-weight: 500;
    line-height: 1.35;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  .stavka-napomena {
    display: block;
    margin-top: 4px;
    color: color-mix(in srgb, #1a1815 68%, transparent);
    font-size: clamp(13px, 1.9dvh, 15px);
    font-weight: 500;
    font-style: normal;
    line-height: 1.3;
  }

  .stavka-napomena--gost {
    margin-top: 0;
    color: color-mix(in srgb, #1a1815 62%, transparent);
    font-size: 13px;
    font-weight: 600;
    text-align: center;
  }

  .primarna-akcija {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    min-width: 0;
  }

  .izazovi-napredak {
    display: grid;
    gap: 6px;
    margin-top: 8px;
  }

  .izazovi-napredak__traka {
    display: block;
    width: 100%;
    height: 7px;
    overflow: hidden;
    border-radius: var(--radijus-pill);
    background: color-mix(in srgb, #1a1815 12%, transparent);
  }

  .izazovi-napredak__traka > span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--boja-zuta-krema);
  }

  .izazovi-napredak__broj {
    color: color-mix(in srgb, #1a1815 70%, transparent);
    font-family: var(--font-tijelo);
    font-size: 14px;
    font-weight: 600;
    line-height: 1.2;
  }

  .cta {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    box-sizing: border-box;
    width: 100%;
    min-height: 46px;
    margin-top: 4px;
    padding: 10px 18px;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-mint);
    color: #fff;
    font-family: var(--font-naslov);
    font-size: 18px;
    font-weight: 700;
    line-height: 1.2;
  }

  .cta-play {
    flex-shrink: 0;
  }

  .strelica {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    color: color-mix(in srgb, var(--boja-plocica-tekst) 55%, transparent);
    font-size: 20px;
    font-weight: 500;
    line-height: 1;
    pointer-events: none;
    transition: transform var(--naslovnica-hover-trajanje) var(--naslovnica-ulaz-ease);
  }

  .navigacijska-stavka.primarna {
    color: #1a1815;
  }

  .navigacijska-stavka.primarna .navigacijska-stavka__vizual {
    grid-template-columns: minmax(0, 1fr);
    align-items: stretch;
    gap: 16px;
    min-height: 112px;
    padding: 20px;
    border-color: transparent;
    background: var(--boja-zuta-krema);
  }

  .navigacijska-stavka.primarna .stavka-sadrzaj {
    gap: 16px;
  }

  .navigacijska-stavka.primarna .stavka-tekst {
    gap: 4px;
  }

  .navigacijska-stavka.primarna .stavka-tekst strong {
    font-size: var(--font-brza-igra);
    font-weight: 700;
  }

  .navigacijska-stavka.primarna .stavka-tekst small:not(.stavka-napomena) {
    color: color-mix(in srgb, #1a1815 72%, transparent);
    font-size: 20px;
    font-weight: 500;
  }

  .navigacijska-stavka.primarna .stavka-napomena {
    margin-top: 0;
    color: color-mix(in srgb, #1a1815 58%, transparent);
    font-size: 14px;
    font-weight: 500;
    line-height: 1.3;
  }

  .navigacijska-stavka.primarna .cta {
    margin-top: 0;
    min-height: 46px;
  }

  @media (min-width: 1000px) {
    .landing {
      --ikona-primarna: 78px;
      --ikona-sporedna: 48px;
      --padding-stavke: 22px 24px;
      --font-brza-igra: 24px;
    }

    .navigacijska-stavka.primarna .navigacijska-stavka__vizual {
      grid-template-columns: minmax(0, 1fr) 300px;
      align-items: stretch;
      gap: 24px;
      min-height: 128px;
      padding: 24px;
    }

    .navigacijska-stavka.primarna .primarna-akcija {
      align-self: center;
      width: 300px;
    }

    .navigacijska-stavka.primarna .cta {
      width: 300px;
      min-height: 56px;
      margin-top: 0;
      padding: 14px 20px;
      border-radius: var(--radijus-kontrola);
      font-size: 20px;
    }
  }

  @media (hover: hover) and (pointer: fine) {
    .navigacijska-stavka:hover,
    .navigacijska-stavka:hover .navigacijska-stavka__vizual,
    .sporedni-precac:hover {
      opacity: 1;
    }

    .navigacijska-stavka:hover .navigacijska-stavka__vizual {
      border-color: color-mix(in srgb, var(--boja-mint) 55%, var(--boja-plocica-obrub));
      box-shadow: var(--sjena-stavke-hover);
    }

    .navigacijska-stavka.primarna:hover .navigacijska-stavka__vizual {
      border-color: transparent;
    }

    @media (prefers-reduced-motion: no-preference) {
      :global(html:not([data-animacije-sucelja='iskljucene']))
        .navigacijska-stavka:hover
        .navigacijska-stavka__ulaz {
        transform: translateY(-3px);
      }

      :global(html:not([data-animacije-sucelja='iskljucene']))
        .navigacijska-stavka:hover
        .strelica {
        transform: translateX(4px);
      }

      :global(html:not([data-animacije-sucelja='iskljucene']))
        .navigacijska-stavka:hover
        .stavka-ikona {
        transform: scale(1.08) rotate(4deg);
      }

      :global(html:not([data-animacije-sucelja='iskljucene']))
        .navigacijska-stavka.primarna:hover
        .stavka-ikona {
        transform: scale(1.1) rotate(-5deg);
      }

      :global(html:not([data-animacije-sucelja='iskljucene']))
        .sporedni-precac:hover
        .sporedni-precac__ikona
        img {
        transform: scale(1.08);
      }
    }

    .sporedni-precac:hover .sporedni-precac__vizual {
      color: var(--boja-akcent-tekst);
      background: var(--boja-povrsina-2);
      border-color: color-mix(in srgb, #fff 20%, transparent);
    }

    :global(html[data-tema='svijetla']) .sporedni-precac:hover .sporedni-precac__vizual {
      background: color-mix(in srgb, var(--boja-mint) 12%, transparent);
      border-color: color-mix(in srgb, var(--boja-mint) 34%, transparent);
    }
  }

  /* Fizički press na vizualnom sloju — hitbox miruje. */
  @media (prefers-reduced-motion: no-preference) {
    :global(html:not([data-animacije-sucelja='iskljucene']))
      .navigacijska-stavka:active
      .navigacijska-stavka__vizual {
      transform: translateY(2px) scale(0.98);
      box-shadow: 0 1px 3px rgb(0 0 0 / 16%);
      transition-duration: var(--naslovnica-press-down);
    }

    :global(html:not([data-animacije-sucelja='iskljucene']))
      .navigacijska-stavka.primarna:active
      .stavka-ikona {
      transform: scale(0.96) rotate(-2deg);
      transition-duration: var(--naslovnica-press-down);
    }

    :global(html:not([data-animacije-sucelja='iskljucene']))
      .sporedni-precac:active
      .sporedni-precac__vizual {
      transform: translateY(2px) scale(0.98);
      transition-duration: var(--naslovnica-press-down);
    }

    :global(html:not([data-animacije-sucelja='iskljucene']))
      .sporedni-precac:active
      .sporedni-precac__ikona
      img {
      transform: scale(0.96);
      transition-duration: var(--naslovnica-press-down);
    }
  }

  .navigacijska-stavka:focus-visible {
    outline: 3px solid var(--boja-zuta-krema);
    outline-offset: 3px;
  }

  .sporedni-precac:focus-visible {
    outline: 3px solid var(--boja-zuta-krema);
    outline-offset: 2px;
    border-radius: var(--radijus-kontrola);
  }

  .sporedni-red {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-width: 0;
  }

  .sporedna-navigacija {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    width: 100%;
    max-width: 100%;
    margin: 0 auto;
    justify-content: center;
    justify-items: stretch;
    align-items: stretch;
  }

  .sporedni-precac {
    display: block;
    width: 100%;
    min-height: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--boja-tekst-sekundarni);
    font-family: var(--font-tijelo);
    font-size: 16px;
    font-weight: 700;
    line-height: 1.25;
    text-align: center;
    text-decoration: none;
    opacity: 1;
  }

  .sporedni-precac__vizual {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: 8px;
    width: 100%;
    min-height: 100%;
    padding: 12px 8px;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina);
    border: 1px solid color-mix(in srgb, #fff 14%, transparent);
    transform-origin: center bottom;
    transition:
      transform var(--naslovnica-press-up) var(--naslovnica-ulaz-ease),
      background-color var(--anim-trajanje-slide) ease,
      border-color var(--anim-trajanje-slide) ease,
      color var(--anim-trajanje-slide) ease;
  }

  :global(html[data-tema='svijetla']) .sporedni-precac__vizual {
    background: color-mix(in srgb, var(--boja-mint) 7%, transparent);
    border-color: color-mix(in srgb, var(--boja-mint) 26%, transparent);
  }

  .sporedni-precac__tekst {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 0;
    min-height: 0;
  }

  .sporedni-precac__naslov {
    display: block;
    margin: 0;
    font-size: 16px;
    font-weight: 700;
    line-height: 1.2;
  }

  .sporedni-precac__statistika {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }

  .sporedni-precac__podnaslov {
    display: block;
    margin: 0;
    color: color-mix(in srgb, var(--boja-tekst-sekundarni) 88%, transparent);
    font-size: 14px;
    font-weight: 600;
    line-height: 1.25;
    white-space: nowrap;
  }

  .sporedni-precac__broj,
  .sporedni-precac__jedinica {
    color: inherit;
    font: inherit;
  }

  .sporedni-precac img {
    display: block;
    width: 36px;
    height: 36px;
    object-fit: contain;
    transform-origin: center center;
    transition: transform var(--naslovnica-hover-trajanje) var(--naslovnica-ulaz-ease);
  }

  /* Ulazi — klase u markupu; backwards fill samo tijekom stagger odgode. */
  @media (prefers-reduced-motion: no-preference) {
    :global(html:not([data-animacije-sucelja='iskljucene'])) .naslovnica-kartica-ulaz {
      animation: naslovnica-kartica-ulaz var(--naslovnica-ulaz-trajanje) var(--naslovnica-ulaz-ease) both;
      animation-delay: min(
        calc(max(var(--anim-indeks, 0), 0) * var(--naslovnica-stagger-korak)),
        var(--naslovnica-stagger-max)
      );
    }

    :global(html:not([data-animacije-sucelja='iskljucene'])) .naslovnica-ulaz-profil {
      animation: naslovnica-ulaz-profil-kf 300ms var(--naslovnica-ulaz-ease) both;
    }

    :global(html:not([data-animacije-sucelja='iskljucene'])) .naslovnica-ulaz-sporedni {
      animation: naslovnica-ulaz-sporedni-kf 360ms var(--naslovnica-ulaz-ease) both;
      animation-delay: min(
        calc(max(var(--anim-indeks, 0), 0) * var(--naslovnica-stagger-korak)),
        var(--naslovnica-stagger-max)
      );
    }

    :global(html:not([data-animacije-sucelja='iskljucene'])) .naslovnica-ulaz-fade {
      animation: naslovnica-ulaz-fade-kf 300ms var(--naslovnica-ulaz-ease) both;
      animation-delay: min(
        calc(max(var(--anim-indeks, 0), 0) * var(--naslovnica-stagger-korak)),
        var(--naslovnica-stagger-max)
      );
    }
  }

  @media (max-width: 699px) {
    :global(html:not([data-animacije-sucelja='iskljucene'])) .naslovnica-ulaz-fade {
      animation: none;
    }
  }

  .sporedni-precac__ikona {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    flex-shrink: 0;
    overflow: visible;
  }

  .sporedni-precac__badge {
    position: absolute;
    top: -6px;
    right: -10px;
    z-index: 1;
    min-width: 22px;
    height: 20px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--boja-crvena);
    color: #fff;
    font-family: var(--font-tijelo);
    font-size: 14px;
    font-weight: 800;
    line-height: 20px;
    text-align: center;
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--boja-pozadina) 80%, transparent);
    pointer-events: none;
  }

  .landing-footer {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    width: min(100%, var(--sirina-grida));
    text-align: center;
  }

  .podnozje-red {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 4px 8px;
    width: 100%;
    max-width: 100%;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
    line-height: 1.3;
  }

  .podnozje-lijevo,
  .podnozje-desno {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 4px 8px;
  }

  .podnozje-red .razdjelnik {
    color: color-mix(in srgb, var(--boja-tekst-sekundarni) 70%, transparent);
  }

  .zadnje-azuriranje {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 4px 8px;
  }

  .zadnje-azuriranje time {
    white-space: nowrap;
  }

  .copyright {
    white-space: nowrap;
  }

  .landing-footer a {
    display: inline-flex;
    align-items: center;
    padding: clamp(4px, 1dvh, 8px) 2px;
    border: 0;
    background: transparent;
    color: var(--boja-tekst-sekundarni);
    font: inherit;
    font-size: var(--tekst-sitni);
    text-decoration: underline;
    cursor: pointer;
    white-space: nowrap;
  }

  .landing-footer a:hover { color: var(--boja-akcent-tekst); }

  @media (min-width: 1000px) {
    .landing {
      /* Desktop H1 ~60px + top 6px; razmak header→profil 24–40 px. */
      --header-clearance: 70px;
      --razmak-header-profil: 32px;
      --landing-padding-dolje: clamp(8px, 1.8dvh, 24px);
      --font-stavke: 20px;
      --font-opisa: 18px;
      --padding-stavke: 22px 24px;
      --ikona-sporedna: 48px;
      --ikona-primarna: 78px;
      --font-brza-igra: 24px;
      --razmak-stavki: 14px;
      --sjena-stavke: 0 1px 5px rgb(0 0 0 / 16%);
      --sjena-stavke-hover: 0 4px 16px rgb(0 0 0 / 20%);
    }

    .izbornik,
    .navigacijski-blok {
      gap: 24px;
    }

    .profil-red {
      align-items: stretch;
      width: 100%;
    }

    .profil-red :global(.naslovnica-napredak-omotac) {
      width: 100%;
      max-width: 100%;
      min-width: 0;
      margin: 0;
    }

    .brze-postavke-blok {
      gap: 12px;
      padding-top: 12px;
      width: 100%;
      max-width: none;
      margin-inline: 0;
    }

    .izazovi-napredak__broj {
      font-size: 16px;
    }

    .landing-footer {
      width: min(100%, var(--sirina-grida));
      justify-content: stretch;
      text-align: left;
    }

    .podnozje-red {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      align-items: center;
      gap: 12px 16px;
    }

    .podnozje-lijevo {
      flex-wrap: wrap;
      justify-content: flex-start;
      justify-self: start;
      min-width: 0;
      max-width: 100%;
    }

    .copyright {
      justify-self: center;
      text-align: center;
      min-width: 0;
    }

    .podnozje-desno {
      flex-wrap: wrap;
      justify-content: flex-end;
      justify-self: end;
      min-width: 0;
      max-width: 100%;
    }

    .zadnje-azuriranje {
      justify-content: flex-start;
    }

    .glavna-navigacija {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      align-items: stretch;
    }

    .navigacijska-stavka {
      height: 100%;
    }

    .navigacijska-stavka .navigacijska-stavka__vizual {
      min-height: 116px;
      height: 100%;
      box-sizing: border-box;
    }

    .navigacijska-stavka.primarna {
      grid-column: 1 / -1;
      height: auto;
    }

    .navigacijska-stavka.primarna .navigacijska-stavka__vizual {
      height: auto;
    }

    .sporedni-red {
      align-items: stretch;
      justify-content: stretch;
      gap: 0;
      margin-top: 0;
      width: 100%;
    }

    .sporedna-navigacija {
      gap: var(--razmak-stavki);
      margin: 0;
      width: 100%;
      max-width: none;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      justify-content: stretch;
      justify-items: stretch;
    }

    .sporedni-precac {
      font-size: 15px;
      text-align: left;
    }

    .sporedni-precac__vizual {
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
      min-height: 80px;
      padding: 12px 16px;
      box-sizing: border-box;
    }

    .sporedni-precac__tekst {
      flex: 1 1 auto;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      gap: 8px 12px;
      min-width: 0;
      min-height: 0;
    }

    .sporedni-precac__naslov {
      flex: 1 1 auto;
      min-width: 0;
      color: var(--boja-tekst-osnovni);
      font-size: 18px;
      line-height: 1.2;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sporedni-precac__statistika {
      flex: 0 1 auto;
      align-items: flex-end;
      gap: 2px;
      max-width: 48%;
      text-align: right;
    }

    .sporedni-precac__podnaslov {
      max-width: 100%;
      font-size: 16px;
      line-height: 1.25;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sporedni-precac__broj,
    .sporedni-precac__jedinica {
      color: var(--boja-zuta-krema);
      font-size: 16px;
      font-weight: 700;
      line-height: 1.2;
    }

    .sporedni-precac__badge {
      top: -7px;
      right: -12px;
      font-size: 14px;
      min-width: 22px;
      height: 20px;
      padding: 0 6px;
      line-height: 20px;
    }

    .sporedni-precac img,
    .sporedni-precac__ikona {
      width: 32px;
      height: 32px;
    }

    :global(html[data-tema='svijetla']) .sporedni-precac__broj,
    :global(html[data-tema='svijetla']) .sporedni-precac__jedinica {
      color: color-mix(in srgb, var(--boja-akcent-tekst) 90%, #8a6a00);
    }
  }

  /* Niski desktop: smanji prazan prostor, CTA ostaje vidljiv, scroll je dopušten. */
  @media (min-width: 1000px) and (max-height: 700px) {
    .landing {
      --razmak-stavki: 10px;
      --razmak-header-profil: 24px;
      --landing-padding-dolje: clamp(4px, 1dvh, 12px);
      --padding-stavke: 16px 20px;
      --razmak-naslov-opis: 4px;
    }

    .landing-prostor {
      min-height: 4px;
    }

    .izbornik,
    .navigacijski-blok {
      gap: 12px;
    }

    .navigacijska-stavka .navigacijska-stavka__vizual {
      min-height: 84px;
    }

    .navigacijska-stavka.primarna .navigacijska-stavka__vizual {
      min-height: 100px;
    }
  }

  @media (max-width: 999px) {
    .landing {
      --header-clearance: 48px;
      --razmak-header-profil: 56px;
      --landing-padding-dolje: clamp(6px, 1.2dvh, 12px);
      --font-stavke: clamp(20px, 3dvh, 22px);
      --font-opisa: 18px;
      --ikona-sporedna: 48px;
      --ikona-primarna: 72px;
      --font-brza-igra: 24px;
      /* Ista širina kao header: 16px padding, bez 440px capa. */
      padding-inline: 16px;
    }

    .izbornik,
    .navigacijski-blok {
      gap: 14px;
    }

    /* Isti razmak kao header → profil, samo između profila i Troboja. */
    .navigacijski-blok > .profil-red {
      margin-bottom: calc(var(--razmak-header-profil) - 14px);
    }

    .navigacijska-stavka:not(.primarna) .navigacijska-stavka__vizual {
      min-height: 88px;
      box-sizing: border-box;
    }

    .podnozje-red {
      flex-direction: column;
      gap: 10px;
    }

    .landing-footer a {
      padding: 6px 4px;
      font-size: 13px;
      line-height: 1.3;
    }

    .copyright {
      font-size: 13px;
      line-height: 1.3;
      order: 3;
    }

    .podnozje-desno {
      order: 2;
    }
  }

  @media (max-width: 389px) {
    .landing {
      --font-stavke: 20px;
      --font-opisa: 18px;
      --padding-stavke: 16px 18px;
    }

    /* Uski mobitel: kartice napretka jedna ispod druge, sadržaj u redu. */
    .sporedna-navigacija {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }

    .sporedni-precac {
      text-align: left;
    }

    .sporedni-precac__vizual {
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
      min-height: 0;
      padding: 10px 12px;
    }

    .sporedni-precac__tekst {
      flex: 1 1 auto;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
    }

    .sporedni-precac__naslov {
      flex: 1 1 auto;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-align: left;
    }

    .sporedni-precac__statistika {
      flex: 0 0 auto;
      align-items: flex-end;
      text-align: right;
    }

    .sporedni-precac img,
    .sporedni-precac__ikona {
      width: 32px;
      height: 32px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .navigacijska-stavka__ulaz,
    .navigacijska-stavka__vizual,
    .sporedni-precac__vizual,
    .stavka-ikona,
    .strelica,
    .sporedni-precac img {
      transition: none;
    }

    .naslovnica-kartica-ulaz,
    .naslovnica-ulaz-profil,
    .naslovnica-ulaz-sporedni,
    .naslovnica-ulaz-fade {
      animation: none !important;
    }

    .navigacijska-stavka:hover .navigacijska-stavka__ulaz,
    .navigacijska-stavka:hover .navigacijska-stavka__vizual,
    .navigacijska-stavka:hover .strelica,
    .navigacijska-stavka:hover .stavka-ikona,
    .sporedni-precac:hover .sporedni-precac__ikona img {
      transform: none;
    }
  }

  :global(html[data-animacije-sucelja='iskljucene']) .navigacijska-stavka__vizual {
    transition:
      border-color var(--anim-trajanje-slide) ease,
      box-shadow var(--anim-trajanje-slide) ease;
  }

  :global(html[data-animacije-sucelja='iskljucene']) .sporedni-precac__vizual {
    transition:
      background-color var(--anim-trajanje-slide) ease,
      border-color var(--anim-trajanje-slide) ease,
      color var(--anim-trajanje-slide) ease;
  }

  :global(html[data-animacije-sucelja='iskljucene']) .strelica,
  :global(html[data-animacije-sucelja='iskljucene']) .stavka-ikona,
  :global(html[data-animacije-sucelja='iskljucene']) .sporedni-precac img {
    transition: none;
  }

  :global(html[data-animacije-sucelja='iskljucene']) .naslovnica-kartica-ulaz,
  :global(html[data-animacije-sucelja='iskljucene']) .naslovnica-ulaz-profil,
  :global(html[data-animacije-sucelja='iskljucene']) .naslovnica-ulaz-sporedni,
  :global(html[data-animacije-sucelja='iskljucene']) .naslovnica-ulaz-fade {
    animation: none !important;
  }

  :global(html[data-tema='svijetla']) .landing {
    --sjena-stavke: 0 1px 4px rgb(38 34 27 / 8%);
    --sjena-stavke-hover: 0 4px 14px rgb(38 34 27 / 12%);
  }
</style>
