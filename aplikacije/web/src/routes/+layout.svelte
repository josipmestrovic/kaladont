<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
  import { updated } from '$app/state';
  import { navigating, page } from '$app/stores';
  import { akcijaPuneVerzije, jeNavigacijaOtkazana, nacinPuneVerzije } from '$lib/nova-verzija.js';
  import PrviOtkazNavigacije from '$lib/komponente/PrviOtkazNavigacije.svelte';
  import {
    dohvatiStanjeIgre,
    napustiLokalnuPartiju,
    pokreniSlusateljeIgre,
  } from '$lib/stanje-igre.svelte.js';
  import { jePartijaPoznatoZavrsena } from '$lib/zavrsene-partije.js';
  import {
    izvuciPartijaIdIzPutanje,
    jeProlaznaIgracRuta,
    odlukaPovratka,
    strategijaPreusmjerenjaPovratka,
  } from '$lib/politika-povratka.js';
  import {
    ocistiBlokaduProlaznePovijesti,
    oznaciBlokaduProlaznePovijesti,
  } from '$lib/blokada-prolazne-povijesti.js';
  import { azurirajUlazPartijePriNavigaciji } from '$lib/ulaz-partije-povijest.js';
  import { dohvatiSocket } from '$lib/socket.js';
  import DijalogZauzeteSobe from '$lib/komponente/DijalogZauzeteSobe.svelte';
  import {
    ponistiNastavakNakonSobe,
    zatvoriDijalogZauzeteSobe,
  } from '$lib/zauzeta-privatna-soba.js';
  import {
    dohvatiAuthToken,
    inicijalizirajGostSesiju,
    jeAuthKljucPohrane,
    jeRegistriranKorisnik,
  } from '$lib/identitet.js';
  import { osigurajMigracijuGostIzazovaDana } from '$lib/auth-sesija.js';
  import { pokreniEvidencijuAktivnogDana } from '$lib/aktivnost-dana.js';
  import { pokreniSanducic, postaviPutanjuSanducica } from '$lib/stanje-sanducica.svelte.js';
  import {
    inicijalizirajAudio,
    inicijalizirajGlobalneUiZvukove,
    preucitajUiZvukove,
  } from '$lib/audio-manager.js';
  import { ucitajKriticneIkone, ucitajPozadinskeAseteLandinga } from '$lib/asetovi-core.js';
  import { inicijalizirajFontPostavku } from '$lib/postavke-fonta.js';
  import { inicijalizirajTemu } from '$lib/postavke-teme.js';
  import { inicijalizirajDijagnostikuOdbrojavanja } from '$lib/dijagnostika-odbrojavanja.js';
  import { inicijalizirajDijagnostikuMobilnogFokusa } from '$lib/dijagnostika-mobilni-fokus.js';
  import { inicijalizirajDijagnostikuViewporta } from '$lib/dijagnostika-mobilni-viewport.js';
  import {
    animiranaPozadinaUkljucena,
    inicijalizirajAnimacijuPozadine,
  } from '$lib/postavke-animacije.js';
  import { glasUkljucen, inicijalizirajGlas } from '$lib/glasovni-manager.js';
  import {
    ucitajCitanjeNaglasObavijest,
    ucitajPadajuceRijeci,
  } from '$lib/dinamicni-ucitavac.js';
  import Header from '$lib/komponente/Header.svelte';
  import VezaObavijest from '$lib/komponente/VezaObavijest.svelte';
  import UspjehObavijest from '$lib/komponente/UspjehObavijest.svelte';
  import RedCekanjaKostur from '$lib/komponente/RedCekanjaKostur.svelte';
  import { jeIndeksabilnaPutanja, robotsZaUrl } from '$lib/seo.js';
  import {
    sinkronizirajTutorialKolacicIzPohrane,
    trebaPreskocitiTutorialZbogPutanje,
    tutorialOdradenIzPohrane,
  } from '$lib/tutorial-stanje.js';
  import { postaviTutorialGateAktivan, stanjeTutorialGatea } from '$lib/tutorial-gate-stanje.svelte.js';
  import { oznaciPocetakSesijeAkoTreba } from '$lib/umami-sesija-igre.js';
  import { stanjeVeze } from '$lib/stanje-veze.svelte.js';
  import {
    nagradaIliInfoSmijeBitiVidljiva,
    vezaJeKriticna,
  } from '$lib/prioritet-obavijesti.js';
  import { pauzirajUspjehZbogKriticne, nastaviUspjehNakonKriticne } from '$lib/uspjeh-obavijest.svelte.js';
  import type { Component } from 'svelte';

  let { children, data } = $props();
  let sesijaSpreman = $state(false);
  let desktopPadajuceRijeci = $state(false);
  let reducedMotion = $state(false);
  let animacijaUkljucena = $state(true);
  let prethodnaPutanja = $state<string | null>(null);
  let mozeNaprijed = $state(false);
  let povijestAplikacije: string[] = [];
  let indeksPovijesti = -1;
  let PadajuceRijeciKomponenta = $state<Component | null>(null);
  let CitanjeNaglasKomponenta = $state<Component | null>(null);
  /** Popstate na završenu partiju → afterNavigate zamjena naslovnicom. */
  let preusmjeriNaslovnicuNakonPopstate = false;
  let privatniSadrzajTrebaOsvjeziti = $state(false);
  const identitetPromijenjenUDrugojKartici = $derived(
    privatniSadrzajTrebaOsvjeziti
    || stanjeVeze.stanje === 'druga_kartica',
  );
  const kriticnaVezaAktivna = $derived(
    identitetPromijenjenUDrugojKartici || vezaJeKriticna(stanjeVeze),
  );
  const infoSmijeBitiVidljiv = $derived(nagradaIliInfoSmijeBitiVidljiva(kriticnaVezaAktivna));

  function putanja(dogadaj: { url: URL }): string {
    return `${dogadaj.url.pathname}${dogadaj.url.search}${dogadaj.url.hash}`;
  }

  beforeNavigate((nav) => {
    const { from, to, type, willUnload } = nav;
    const nacin = nacinPuneVerzije({
      novaVerzija: updated.current,
      willUnload,
      tip: type,
      odrediste: to?.url.href,
      trenutno: from?.url.href,
    });
    try {
    if (from && to) prethodnaPutanja = from.url.pathname;
    if (!to) return;

    const odrediste = to.url.pathname;
    const fromPath = from?.url.pathname;
    const partijaId = izvuciPartijaIdIzPutanje(odrediste);

    // Non-popstate (cold-open / CTA / link): očisti zastarjelu popstate marku.
    if (type !== 'popstate') {
      azurirajUlazPartijePriNavigaciji({
        tip: type,
        fromPathname: fromPath,
        toPathname: odrediste,
        dopustiPopstatePartiju: false,
        izvuciPartijaId: izvuciPartijaIdIzPutanje,
      });
      return;
    }

    // #208: presretni povijesni povratak prije mount side-effecta (/red join, interstitial).
    const igra = dohvatiStanjeIgre();
    const aktivnaPartijaId =
      igra.partijaId && !igra.kraj && igra.statusSpremanja === 'nije_zavrsena'
        ? igra.partijaId
        : null;
    const izvorPartijaId = fromPath ? izvuciPartijaIdIzPutanje(fromPath) : null;
    const izvorJeZavrsena = Boolean(
      izvorPartijaId
      && izvorPartijaId !== partijaId
      && jePartijaPoznatoZavrsena(izvorPartijaId),
    );
    const kodPrivatneSobe = izvorJeZavrsena && (igra.jePrivatna || igra.kraj?.jePrivatna)
      ? (igra.kraj?.kodSobe ?? igra.kodSobe ?? null)
      : null;
    const odluka = odlukaPovratka({
      tip: type,
      odredistePathname: odrediste,
      poznatoZavrsenaPartija: partijaId ? jePartijaPoznatoZavrsena(partijaId) : false,
      aktivnaPartijaId,
      izvorPathname: fromPath ?? null,
      izvorJeZavrsenaPartija: izvorJeZavrsena,
      kodPrivatneSobe,
    });
    if (odluka === 'preusmjeri_naslovnica') {
      if (izvorJeZavrsena && (igra.jePrivatna || igra.kraj?.jePrivatna)) {
        try {
          dohvatiSocket().emit('soba:izadji');
        } catch {
          /* socket još nije spreman */
        }
      }
      azurirajUlazPartijePriNavigaciji({
        tip: type,
        fromPathname: fromPath,
        toPathname: '/',
        dopustiPopstatePartiju: false,
        izvuciPartijaId: izvuciPartijaIdIzPutanje,
      });
      // #208: cancel+replaceState utrkuju se s SK history restore — ne otkazuj.
      // Dopusti popstate, blokiraj mount side-effect, zamijeni u afterNavigate.
      if (jeProlaznaIgracRuta(odrediste)) {
        if (strategijaPreusmjerenjaPovratka() === 'dopusti_pa_zamijeni') {
          oznaciBlokaduProlaznePovijesti();
          preusmjeriNaslovnicuNakonPopstate = true;
          return;
        }
      }
      // Završena partija (Obavijesti → Back): cancel+goto ostaje na /obavijesti.
      // Dopusti popstate, ali makni lokalni kraj prije remounta — inače rezultati
      // pushState onečišćuje stack pa replaceState zamijeni krivi zapis.
      const izvorId = fromPath ? izvuciPartijaIdIzPutanje(fromPath) : null;
      if (
        (partijaId && (igra.kraj?.partijaId === partijaId || igra.partijaId === partijaId))
        || (izvorId && (igra.kraj?.partijaId === izvorId || igra.partijaId === izvorId))
      ) {
        napustiLokalnuPartiju();
      }
      preusmjeriNaslovnicuNakonPopstate = true;
      return;
    }
    // #208 D: cross-route dopušteni popstate → marka; same-URL shallow ne bilježi.
    azurirajUlazPartijePriNavigaciji({
      tip: type,
      fromPathname: fromPath,
      toPathname: odrediste,
      dopustiPopstatePartiju: odluka === 'dopusti' && Boolean(partijaId),
      izvuciPartijaId: izvuciPartijaIdIzPutanje,
    });
    } finally {
      const akcija = akcijaPuneVerzije({
        nacin,
        otkazano: jeNavigacijaOtkazana(),
        povratakNaNaslovnicu: preusmjeriNaslovnicuNakonPopstate,
        href: to?.url.href ?? '',
      });
      if (akcija?.vrsta === 'reload') location.reload();
      else if (akcija?.vrsta === 'href' && akcija.zamijeni) location.replace(akcija.href);
      else if (akcija?.vrsta === 'href') location.href = akcija.href;
    }
  });

  $effect(() => {
    if (kriticnaVezaAktivna) pauzirajUspjehZbogKriticne();
    else nastaviUspjehNakonKriticne();
  });

  afterNavigate(({ to, type }) => {
    if (!to) return;
    if (preusmjeriNaslovnicuNakonPopstate) {
      preusmjeriNaslovnicuNakonPopstate = false;
      // Macrotask: pusti mount da potroši blokadu, zatim SK restore, pa zamijeni history.
      setTimeout(() => {
        ocistiBlokaduProlaznePovijesti();
        void goto('/', { replaceState: true });
      }, 0);
      return;
    }
    const novaPutanja = putanja(to);
    if (to.url.pathname === '/izazovi') {
      zatvoriDijalogZauzeteSobe();
      ponistiNastavakNakonSobe();
    }
    postaviPutanjuSanducica(to.url.pathname);
    if (typeof localStorage !== 'undefined') {
      trebaPreskocitiTutorialZbogPutanje(to.url.pathname, localStorage);
    }
    if (povijestAplikacije.length === 0) {
      povijestAplikacije = [novaPutanja];
      indeksPovijesti = 0;
      return;
    }
    if (type === 'popstate') {
      const indeks = povijestAplikacije.lastIndexOf(novaPutanja);
      if (indeks >= 0) indeksPovijesti = indeks;
    } else {
      povijestAplikacije = povijestAplikacije.slice(0, indeksPovijesti + 1);
      povijestAplikacije.push(novaPutanja);
      indeksPovijesti += 1;
    }
    mozeNaprijed = indeksPovijesti < povijestAplikacije.length - 1;
  });

  // Čekaonica i partija nemaju zajedničko zaglavlje. Naslovnica: logo lijevo + profil desno.
  let tutorialGateKlijentSpreman = $state(false);
  const bezHeadera = $derived(
    $page.url.pathname === '/red' ||
      $page.url.pathname.startsWith('/partija/') ||
      (tutorialGateKlijentSpreman
        ? stanjeTutorialGatea.aktivan
        : Boolean(data.tutorialGateNaNaslovnici) && $page.url.pathname === '/'),
  );
  const urlCilja = $derived($navigating?.to?.url ?? $page.url);
  // Kostur na /red: dok sesija nije gotova ili dok traje navigacija prema redu.
  const prikaziKosturCekanja = $derived(
    urlCilja.pathname === '/red' &&
      ((!sesijaSpreman && $page.url.pathname === '/red') || (sesijaSpreman && $navigating !== null)),
  );
  const brojMjestaKostura = $derived((() => {
    const mod = urlCilja.searchParams.get('mod');
    // PR06: kostur prati stvarni format (2/3/4); puna Igraj matrica dolazi u PR14.
    if (mod === 'dva_igraca') return 2;
    if (mod === 'tri_igraca') return 3;
    return 4;
  })());
  // Indeksabilne rute: children odmah (SSR + klijent, bez flasha).
  // Ostalo: čekaj gost-sesiju da socket/API imaju token prije interakcije.
  const prikaziChildren = $derived(
    jeIndeksabilnaPutanja($page.url.pathname) || sesijaSpreman,
  );
  const robotsMeta = $derived(robotsZaUrl($page.url));
  // Bočne partije: desktop prostor + ručna postavka; reduced motion ima prednost.
  const prikaziPadajuceRijeci = $derived(
    $page.url.pathname === '/' &&
      sesijaSpreman &&
      !stanjeTutorialGatea.aktivan &&
      desktopPadajuceRijeci &&
      animacijaUkljucena &&
      !reducedMotion,
  );

  $effect(() => {
    if (!prikaziPadajuceRijeci || PadajuceRijeciKomponenta) return;
    let otkazano = false;
    void ucitajPadajuceRijeci()
      .then((komponenta) => {
        if (!otkazano) PadajuceRijeciKomponenta = komponenta as Component;
      })
      .catch(() => {
        // Dekorativna animacija — tihi pad ne smije blokirati naslovnicu.
      });
    return () => {
      otkazano = true;
    };
  });

  $effect(() => {
    const ukljucen = $glasUkljucen;
    if (!ukljucen || CitanjeNaglasKomponenta) return;
    let otkazano = false;
    void ucitajCitanjeNaglasObavijest()
      .then((komponenta) => {
        if (!otkazano) CitanjeNaglasKomponenta = komponenta as Component;
      })
      .catch(() => {
        // Obavijest o čitanju nije kritična za igru.
      });
    return () => {
      otkazano = true;
    };
  });

  onMount(() => {
    oznaciPocetakSesijeAkoTreba();
    if (typeof localStorage !== 'undefined') {
      sinkronizirajTutorialKolacicIzPohrane(localStorage);
      trebaPreskocitiTutorialZbogPutanje($page.url.pathname, localStorage);
      postaviTutorialGateAktivan(
        $page.url.pathname === '/'
        && Boolean(data.tutorialGateNaNaslovnici)
        && !tutorialOdradenIzPohrane(localStorage),
      );
      tutorialGateKlijentSpreman = true;
    } else {
      tutorialGateKlijentSpreman = true;
    }
    inicijalizirajTemu();
    inicijalizirajFontPostavku();
    inicijalizirajAnimacijuPozadine();
    inicijalizirajGlas();
    inicijalizirajAudio();
    inicijalizirajDijagnostikuOdbrojavanja({ okruzenje: data.okruzenje });
    inicijalizirajDijagnostikuMobilnogFokusa({ okruzenje: data.okruzenje });
    inicijalizirajDijagnostikuViewporta({ okruzenje: data.okruzenje });

    let zaustaviEvidenciju = () => {};
    let zaustaviSanducic = () => {};
    const naNaslovnici = $page.url.pathname === '/';
    const sesija = inicijalizirajGostSesiju();
    if (jeRegistriranKorisnik()) {
      void osigurajMigracijuGostIzazovaDana();
    }
    let prethodniAuthToken = dohvatiAuthToken();
    const naPromjenuAuthPohrane = (dogadaj: StorageEvent) => {
      if (!jeAuthKljucPohrane(dogadaj.key)) return;
      const noviAuthToken = dohvatiAuthToken();
      if (noviAuthToken === prethodniAuthToken) return;
      const prvoGostovanjeUDvijeKartice =
        !prethodniAuthToken && /^gost\./.test(noviAuthToken);
      prethodniAuthToken = noviAuthToken;
      if (prvoGostovanjeUDvijeKartice) return;
      privatniSadrzajTrebaOsvjeziti = true;
    };
    window.addEventListener('storage', naPromjenuAuthPohrane);
    postaviPutanjuSanducica($page.url.pathname);

    const odjavaAnimacije = animiranaPozadinaUkljucena.subscribe((v) => {
      animacijaUkljucena = v;
    });

    // Padajuće partije od 1280px — uži desktop nema dovoljno bočnog prostora uz 980px sadržaj.
    const upitPadajucih = window.matchMedia('(min-width: 1280px)');
    const upitReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const osvjeziPadajuce = () => {
      desktopPadajuceRijeci = upitPadajucih.matches;
    };
    const osvjeziReduced = () => {
      reducedMotion = upitReduced.matches;
    };
    osvjeziPadajuce();
    osvjeziReduced();
    upitPadajucih.addEventListener('change', osvjeziPadajuce);
    upitReduced.addEventListener('change', osvjeziReduced);

    void (async () => {
      try {
        void ucitajKriticneIkone();
        await sesija.catch(() => {});
        sesijaSpreman = true;
        if (naNaslovnici) {
          ucitajPozadinskeAseteLandinga();
          preucitajUiZvukove();
        }
      } catch {
        sesijaSpreman = true;
      }

      inicijalizirajGlobalneUiZvukove();
      pokreniSlusateljeIgre();
      zaustaviEvidenciju = pokreniEvidencijuAktivnogDana();
      zaustaviSanducic = pokreniSanducic();
    })();

    return () => {
      odjavaAnimacije();
      window.removeEventListener('storage', naPromjenuAuthPohrane);
      upitPadajucih.removeEventListener('change', osvjeziPadajuce);
      upitReduced.removeEventListener('change', osvjeziReduced);
      zaustaviEvidenciju();
      zaustaviSanducic();
    };
  });
</script>

<svelte:head>
  <meta name="robots" content={robotsMeta} />
  {#if data.umami}
    <!-- Fail-closed stub (sync) → defer IIFE iz TS → defer Umami. Bez sync mrežnog fetcha sanitizera. -->
    {@html `<script>window.kaladontUmamiBeforeSend=window.kaladontUmamiBeforeSend||function(){return false;};</script>`}
    <script defer src="/umami-before-send.js"></script>
    <script
      defer
      src="{data.umami.url}/script.js"
      data-website-id={data.umami.websiteId}
      data-before-send="kaladontUmamiBeforeSend"
    ></script>
  {/if}
</svelte:head>

<PrviOtkazNavigacije />
<div class:landing-shell={$page.url.pathname === '/'} class="aplikacija">
  <DijalogZauzeteSobe />
  <div class="status-obavijesti">
    <VezaObavijest />
    {#if !identitetPromijenjenUDrugojKartici}
      {#if infoSmijeBitiVidljiv}
        <UspjehObavijest />
      {/if}
      {#if CitanjeNaglasKomponenta}
        <CitanjeNaglasKomponenta />
      {/if}
    {/if}
  </div>
  {#if identitetPromijenjenUDrugojKartici}
    <main class="kartica-promjena-identiteta">
      <p class="nadnaslov">Sigurnost računa</p>
      <h1>Identitet je promijenjen u drugoj kartici</h1>
      <p>
        Ova kartica više ne prikazuje privatne podatke starog identiteta.
        Osvježi je prije nastavka.
      </p>
      <button type="button" onclick={() => window.location.reload()}>
        Osvježi ovu karticu
      </button>
    </main>
  {:else}
    {#if prikaziPadajuceRijeci && PadajuceRijeciKomponenta}
      <PadajuceRijeciKomponenta />
    {/if}
    <!-- Naslovnica: Header (s h1) i u SSR-u prije gost-sesije, radi indeksabilnog naslova. -->
    {#if !bezHeadera && (sesijaSpreman || jeIndeksabilnaPutanja($page.url.pathname))}
      <Header {prethodnaPutanja} {mozeNaprijed} />
    {/if}
    <div
      class:landing-stranica={$page.url.pathname === '/'}
      class:stranica--partija={$page.url.pathname.startsWith('/partija/')}
      class="stranica"
    >
      {#if prikaziKosturCekanja}
        <RedCekanjaKostur ukupnoMjesta={brojMjestaKostura} />
      {:else if prikaziChildren}
        <!-- Indeksabilni SSR ostaje u DOM-u; inert sprječava klikove prije gost-sesije/hidracije. -->
        <div class="stranica-sadrzaj" inert={!sesijaSpreman ? true : undefined}>
          {@render children()}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .aplikacija {
    position: relative;
    min-height: 100vh;
    min-height: 100dvh;
  }

  /* Header iznad .stranica — inače profil-izbornik završi ispod sadržaja stranice. */
  .aplikacija :global(.header) {
    position: relative;
    z-index: 10;
  }

  .aplikacija .stranica {
    position: relative;
    z-index: 1;
  }

  /* Naslovnički Header mora ostati absolute overlay (ne relative iz pravila iznad). */
  .aplikacija.landing-shell :global(.header.header--naslovnica) {
    position: absolute;
    z-index: 10;
  }

  .aplikacija.landing-shell {
    isolation: isolate;
  }

  .status-obavijesti {
    position: fixed;
    z-index: 1300;
    top: 12px;
    left: 50%;
    display: grid;
    width: min(620px, calc(100vw - 24px));
    max-height: calc(100dvh - 24px);
    gap: 8px;
    overflow-y: auto;
    transform: translateX(-50%);
    pointer-events: none;
  }

  .status-obavijesti :global(.veza-obavijest),
  .status-obavijesti :global(.obavijest-citanja-naglas),
  .status-obavijesti :global(.uspjeh-obavijest) {
    position: relative;
    inset: auto;
    width: 100%;
    transform: none;
    pointer-events: auto;
  }

  .stranica {
    width: 100%;
    min-width: 0;
    max-width: 100%;
    margin: 0 auto;
    padding: 0 16px;
    overflow-x: clip;
  }

  .stranica-sadrzaj {
    display: contents;
  }

  .kartica-promjena-identiteta {
    width: min(440px, calc(100vw - 32px));
    min-height: 70dvh;
    display: flex;
    margin: 0 auto;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 16px;
  }

  .kartica-promjena-identiteta .nadnaslov {
    margin: 0;
    color: var(--boja-akcent);
    font-size: var(--tekst-sitni);
    font-weight: 800;
    text-transform: uppercase;
  }

  .kartica-promjena-identiteta h1,
  .kartica-promjena-identiteta p {
    margin: 0;
  }

  .kartica-promjena-identiteta p {
    color: var(--boja-tekst-sekundarni);
    line-height: 1.5;
  }

  .kartica-promjena-identiteta button {
    padding: 14px 24px;
    border: none;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  @media (min-width: 1000px) {
    .stranica {
      max-width: 980px;
    }
  }

  /* Naslovnica: bez dodatnog side-paddinga — širinu dijele header i .landing (16px). */
  .stranica.landing-stranica {
    max-width: 100%;
    padding-inline: 0;
    min-height: 100vh;
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
  }

  /* Partija: pusti bleed gornje meta trake (100vw); html/body i dalje clipaju scroll. */
  .stranica.stranica--partija {
    overflow-x: visible;
  }

  @media (max-width: 999px) {
    .stranica.landing-stranica {
      overflow-x: clip;
    }
  }
</style>
