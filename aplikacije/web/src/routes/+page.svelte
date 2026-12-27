<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { afterNavigate, goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { NAJNOVIJE_IZDANJE } from '$lib/izdanja.js';
  import { zagrijGameplayZvukove } from '$lib/audio-manager.js';
  import { putanjaZaFormatBrzeIgre, type FormatBrzeIgre } from '$lib/brza-igra-popup.js';
  import { postaviNamjeruUlaskaURed } from '$lib/namjera-ulaska-u-red.js';
  import PopupBrzaIgra from '$lib/komponente/PopupBrzaIgra.svelte';
  import {
    defaultOpisIzazova,
    type PrikazIzazovaKartice,
  } from '$lib/naslovnica-izazovi.js';
  import BrzePostavke from '$lib/komponente/BrzePostavke.svelte';
  import NaslovnicaNapredak from '$lib/komponente/NaslovnicaNapredak.svelte';
  import KarticaIzazovDana from '$lib/komponente/KarticaIzazovDana.svelte';
  import type { IzazovDanaDto } from 'zajednicko';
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
    izracunajAktivneMisije,
    jedinicaAktivnihMisija,
    natpisBadgaMisija,
    type PrikazAktivnihMisija,
  } from '$lib/naslovnica-misije.js';
  import { spojiSazetakNaBadgee } from '$lib/naslovnica-sazetak-ui.js';
  import {
    TEASER_DOSTIGNUCA_GOSTA,
    TEASER_KOLEKCIJE_GOSTA,
    TEASER_MISIJE_GOSTA,
    prikaziTeaserPrecacaGosta,
  } from '$lib/naslovnica-precaci.js';
  import type { TekstSazetkaLjestvice } from '$lib/naslovnica-ljestvice.js';
  import NaslovnicaVodic from '$lib/komponente/NaslovnicaVodic.svelte';
  import {
    NASLOVNICA_SEO_DESCRIPTION,
    NASLOVNICA_SEO_TITLE,
    faqPageJsonLd,
    naslovnicaJsonLd,
    oblikOcjena,
    tekstProsjeka,
  } from '$lib/seo.js';
  import { stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import {
    dohvatiStanjeNaslovnice,
    invalidirajNaslovnicaSazetak,
    osigurajNaslovnicaSazetak,
  } from '$lib/stanje-naslovnica.svelte.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';
  import { dohvatiStanjeMisija } from '$lib/misije-klijent.js';
  import {
    primijeniGostPohranuNaStanje,
    procitajGostMisijePohranu,
    spremiGostMisijePohranu,
    uskladiGostPohranuSaStanjem,
  } from '$lib/misije-gost-pohrana.js';
  import {
    gostImaLokalniTragMisija,
    izracunajAktivneMisijeIzGostPohrane,
  } from '$lib/naslovnica-gost-misije.js';
  import { brojIgaraZaOnboarding } from '$lib/onboarding-sljedeci-koraci.js';
  import { procitajBrojStvarnihIgara } from '$lib/odigrane-stvarne-igre.js';
  import { PORUKE } from 'zajednicko';
  import {
    sinkronizirajTutorialKolacicIzPohrane,
    trebaPrikazatiTutorialGate,
    tutorialOdradenIzPohrane,
  } from '$lib/tutorial-stanje.js';
  import { postaviTutorialGateAktivan } from '$lib/tutorial-gate-stanje.svelte.js';

  let { data } = $props();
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
  let gostMisijeSazetak = $state<PrikazAktivnihMisija | null>(null);
  const misijeAktivne = $derived(
    naslovnica.misije
      ? {
          dnevneAktivne: naslovnica.misije.dnevneAktivne,
          tjedneAktivne: naslovnica.misije.tjedneAktivne,
          ukupnoAktivnih: naslovnica.misije.ukupnoAktivnih,
        }
      : naslovnica.sazetak?.profil.vrsta === 'gost'
        ? (gostMisijeSazetak ?? prazneMisije)
        : zadnjeMisijeRegistriranog,
  );
  const misijeBadge = $derived(natpisBadgaMisija(misijeAktivne));
  const misijeBroj = $derived(misijeAktivne.ukupnoAktivnih);
  const misijeJedinica = $derived(jedinicaAktivnihMisija(misijeBroj));
  const godinaCopyright = new Date().getFullYear();
  const dnevniIzazov = $derived(naslovnica.sazetak?.dnevniIzazov ?? null);
  const dnevniKartica = $derived.by((): IzazovDanaDto | null => {
    if (!dnevniIzazov) return null;
    return {
      lokalniDatum: dnevniIzazov.lokalniDatum,
      challengeId: dnevniIzazov.challengeId as IzazovDanaDto['challengeId'],
      naziv: dnevniIzazov.naziv,
      level: dnevniIzazov.level,
      format: dnevniIzazov.format,
      varijanta: dnevniIzazov.varijanta as IzazovDanaDto['varijanta'],
      opisCilja: dnevniIzazov.opisCilja,
      xpBonusa: 200,
      dovrsenDanas: dnevniIzazov.dovrsenDanas,
      statusKataloga: dnevniIzazov.statusKataloga,
    };
  });

  const FOCUS_REFRESH_MS = 45_000;
  let zadnjiFocusRefresh = 0;
  let izazoviPrikaz = $state<PrikazIzazovaKartice>({
    vrsta: 'default',
    opis: defaultOpisIzazova(),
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
  const dostignucaBrojTekst = $derived(natpisBadgaDostignuca(dostignucaZvjezdice));
  const dostignucaTooltip = $derived(labelaZvjezdicaDostignuca(dostignucaZvjezdice));
  const jeGost = $derived(
    stanjeProfila.status === 'spreman' && stanjeProfila.profil?.vrsta === 'gost',
  );
  const brojIgaraNaslovnice = $derived(
    brojIgaraZaOnboarding({
      lokalniBroj: procitajBrojStvarnihIgara(stanjeProfila.profil?.igracId),
      odigraneJavne: stanjeProfila.profil?.odigraneJavne,
    }),
  );
  const teaserMisije = $derived(
    prikaziTeaserPrecacaGosta(jeGost, misijeBroj === 0 && brojIgaraNaslovnice === 0),
  );
  const teaserKolekcije = $derived(
    prikaziTeaserPrecacaGosta(jeGost, brojRijeciKolekcije === 0),
  );
  const teaserDostignuca = $derived(
    prikaziTeaserPrecacaGosta(jeGost, dostignucaZvjezdice.ukupno === 0),
  );
  const misijeAria = $derived(
    teaserMisije ? TEASER_MISIJE_GOSTA : ariaBadgaMisija(misijeAktivne),
  );
  const kolekcijaAria = $derived(
    teaserKolekcije
      ? `Kolekcija, ${TEASER_KOLEKCIJE_GOSTA}`
      : brojRijeciKolekcije === null
        ? 'Kolekcija'
        : `Kolekcija, ${kolekcijaBrojLabela}`,
  );
  const dostignucaAria = $derived(
    teaserDostignuca ? TEASER_DOSTIGNUCA_GOSTA : ariaBadgaDostignuca(dostignucaZvjezdice),
  );
  let prikaziTutorialGate = $state(Boolean(data.tutorialGateNaNaslovnici));

  function osvjeziTutorialGate() {
    if (typeof localStorage === 'undefined') return;
    sinkronizirajTutorialKolacicIzPohrane(localStorage);
    const lokalnoTrebaGate = trebaPrikazatiTutorialGate({
      putanja: '/',
      tutorialOdraden: tutorialOdradenIzPohrane(localStorage),
      imaPostojeciGostToken: false,
    });
    // SSR odluka ostaje za crawlere i kolačić; localStorage samo sakrije gate starom gostu.
    prikaziTutorialGate = Boolean(data.tutorialGateNaNaslovnici) && lokalnoTrebaGate;
    postaviTutorialGateAktivan(prikaziTutorialGate);
  }

  function kreniUTutorial() {
    zagrijGameplayZvukove();
    void goto('/tutorial');
  }

  let popupBrzaIgraOtvoren = $state(false);

  function otvoriPopupBrzeIgre(opcije: { izQueryja?: boolean } = {}) {
    if (!opcije.izQueryja) {
      zabiljeziUmamiDogadjaj('mod-klik', { mod: 'brza_igra', izvor: 'naslovnica' });
    }
    zagrijGameplayZvukove();
    popupBrzaIgraOtvoren = true;
    if (opcije.izQueryja) {
      // #208: iz ?igraj=1 zamijeni history zapis — Back ne smije ponoviti deep-link.
      void goto('/', { replaceState: true });
    }
  }

  function zatvoriPopupBrzeIgre() {
    popupBrzaIgraOtvoren = false;
  }

  function odaberiFormatBrzeIgre(format: FormatBrzeIgre) {
    popupBrzaIgraOtvoren = false;
    postaviNamjeruUlaskaURed();
    void goto(putanjaZaFormatBrzeIgre(format));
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
    izazoviPrikaz = { vrsta: 'default', opis: defaultOpisIzazova() };
    brojRijeciKolekcije = null;
    dostignucaZvjezdice = {
      ukupno: 0,
      maksimalno: MAKSIMALNO_ZVJEZDICA_NASLOVNICA,
    };
    ljestviceTekst = null;
    zadnjeMisijeRegistriranog = prazneMisije;
    gostMisijeSazetak = null;
  }

  async function osvjeziGostMisijeNaNaslovnici() {
    if (!jeGost) return;
    const igracId = stanjeProfila.profil?.igracId ?? naslovnica.igracId;
    if (!igracId) return;
    const lokalno = izracunajAktivneMisijeIzGostPohrane(procitajGostMisijePohranu(), igracId);
    if (lokalno) gostMisijeSazetak = lokalno;
    if (brojIgaraNaslovnice < 1 && !gostImaLokalniTragMisija(procitajGostMisijePohranu(), igracId)) {
      return;
    }
    try {
      const stanje = await dohvatiStanjeMisija();
      const pohrana = uskladiGostPohranuSaStanjem(igracId, stanje, procitajGostMisijePohranu());
      spremiGostMisijePohranu(pohrana);
      gostMisijeSazetak = izracunajAktivneMisije(primijeniGostPohranuNaStanje(stanje, pohrana));
    } catch {
      if (lokalno) gostMisijeSazetak = lokalno;
    }
  }

  async function osvjeziNaslovnicu(opcije: { forsaj?: boolean } = {}) {
    await osigurajNaslovnicaSazetak({ forsaj: opcije.forsaj });
    if (naslovnica.status === 'spreman' || naslovnica.status === 'greska') {
      primijeniSazetakNaUi();
    }
    void osvjeziGostMisijeNaNaslovnici();
  }

  let igrajQueryPotrosen = false;
  function pokreniIgrajQueryAkoTreba() {
    if (igrajQueryPotrosen) return;
    if ($page.url.pathname !== '/') return;
    if (prikaziTutorialGate) return;
    if ($page.url.searchParams.get('igraj') !== '1') return;
    igrajQueryPotrosen = true;
    otvoriPopupBrzeIgre({ izQueryja: true });
  }

  afterNavigate(({ from, to }) => {
    if (!to || to.url.pathname !== '/') return;
    // Povratak na `/` iz druge rute — forsaj da badgei nisu zastarjeli (npr. nakon prijave).
    if (from && from.url.pathname !== '/') {
      void osvjeziNaslovnicu({ forsaj: true });
      void osvjeziGostMisijeNaNaslovnici();
    }
    // ?igraj=1 i nakon klijentske navigacije na naslovnicu.
    pokreniIgrajQueryAkoTreba();
  });

  onDestroy(() => {
    postaviTutorialGateAktivan(false);
  });

  onMount(() => {
    osvjeziTutorialGate();
    // ?igraj=1 → popup Brze igre (bez predodabira formata).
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
    void osvjeziGostMisijeNaNaslovnici();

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
  jsonLd={[...naslovnicaJsonLd(data.ocjena), faqPageJsonLd()]}
/>

{#if prikaziTutorialGate}
<main class="landing tutorial-gate" data-testid="tutorial-gate">
  <h1 id="tutorial-gate-naslov" class="tutorial-gate-naslov">{PORUKE.tutorialGateNaslov}</h1>
  <div class="tutorial-gate-sredina">
    <button
      type="button"
      class="navigacijska-stavka primarna tutorial-gate-kartica"
      data-testid="tutorial-nauci"
      aria-labelledby="tutorial-gate-kartica-naslov"
      aria-describedby="tutorial-gate-kartica-opis"
      onclick={kreniUTutorial}
    >
      <span class="stavka-sadrzaj">
        <span class="stavka-tekst">
          <strong id="tutorial-gate-kartica-naslov">{PORUKE.tutorialKarticaNaslov}</strong>
          <small id="tutorial-gate-kartica-opis">{PORUKE.tutorialKarticaOpis}</small>
        </span>
      </span>
      <span class="primarna-akcija">
        <span class="cta" aria-hidden="true">
          <svg class="cta-play" viewBox="0 0 12 14" width="16" height="18" aria-hidden="true">
            <path fill="currentColor" d="M1 1.2v11.6L11 7 1 1.2Z" />
          </svg>
          {PORUKE.tutorialIgrajOdmah}
        </span>
      </span>
    </button>
    <nav class="tutorial-gate-racun" aria-label="Račun">
      <p>
        {`${PORUKE.tutorialGatePrijavaPrije} `}
        <a
          href="/prijava"
          data-testid="tutorial-gate-prijava"
          onclick={() => {
            zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'naslovnica' });
            zabiljeziUmamiDogadjaj('tutorial-auth', { vrsta: 'login', mjesto: 'pre_tutorial' });
          }}
        >{PORUKE.tutorialGatePrijavaLink}</a>
      </p>
      <p>
        <a
          href="/registracija"
          data-testid="tutorial-gate-registracija"
          onclick={() => {
            zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'naslovnica' });
            zabiljeziUmamiDogadjaj('tutorial-auth', { vrsta: 'signup', mjesto: 'pre_tutorial' });
          }}
        >{PORUKE.tutorialGateRegistracija}</a>
      </p>
    </nav>
  </div>
</main>
{:else}
<main class="landing">
  <section class="izbornik" aria-labelledby="naslov-kaladont">
    <div class="navigacijski-blok">
      <div class="profil-red">
        <NaslovnicaNapredak />
      </div>
      {#if dnevniKartica}
        <KarticaIzazovDana dnevni={dnevniKartica} {jeGost} kompaktno />
      {/if}
      <nav class="glavna-navigacija" aria-label="Glavna navigacija">
        <button
          type="button"
          class="navigacijska-stavka primarna"
          aria-labelledby="naslov-brza-igra"
          aria-describedby="opis-brza-igra napomena-brza-igra{jeGost ? ' gost-napomena-brza-igra' : ''}"
          data-testid="naslovnica-brza-igra"
          onclick={() => otvoriPopupBrzeIgre()}
        >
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
              <small id="opis-brza-igra">Igraj online u dvoje ili troje.</small>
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
                >Bez registracije</small
              >
            {/if}
          </span>
        </button>

        <a
          href="/izazovi"
          class="navigacijska-stavka"
          aria-labelledby="naslov-izazovi"
          aria-describedby="opis-izazovi"
          data-testid="naslovnica-izazovi"
          onclick={() => zabiljeziUmamiDogadjaj('mod-klik', { mod: 'izazovi', izvor: 'naslovnica' })}
        >
          <span class="stavka-sadrzaj">
            <img class="stavka-ikona" src="/ikone/06-trofej.webp" alt="" width="58" height="58" />
            <span class="stavka-tekst">
              <strong id="naslov-izazovi">Izazovi</strong>
              <small id="opis-izazovi">{izazoviPrikaz.opis}</small>
            </span>
          </span>
          <span class="strelica" aria-hidden="true">›</span>
        </a>

        <a
          href="/trening"
          class="navigacijska-stavka"
          aria-labelledby="naslov-trening"
          aria-describedby="opis-trening"
          data-testid="naslovnica-trening"
          onclick={naTreningKlik}
        >
          <span class="stavka-sadrzaj">
            <img class="stavka-ikona" src="/ikone/67-zagrijavanje-bot.webp" alt="" width="58" height="58" />
            <span class="stavka-tekst">
              <strong id="naslov-trening">Trening</strong>
              <small id="opis-trening">Vježbaj protiv botova i biraj si težinu.</small>
            </span>
          </span>
          <span class="strelica" aria-hidden="true">›</span>
        </a>

        <a
          href="/soba/kreiraj"
          class="navigacijska-stavka privatna"
          aria-labelledby="naslov-privatna"
          aria-describedby="opis-privatna"
          data-testid="naslovnica-privatna-soba"
          onclick={() => zabiljeziUmamiDogadjaj('mod-klik', { mod: 'privatna_soba', izvor: 'naslovnica' })}
        >
          <span class="stavka-sadrzaj">
            <img class="stavka-ikona" src="/ikone/18-privatna-soba.webp" alt="" width="58" height="58" />
            <span class="stavka-tekst">
              <strong id="naslov-privatna">Privatna soba</strong>
              <small id="opis-privatna">Pozovi ekipu i igrajte po svojim pravilima.</small>
            </span>
          </span>
          <span class="strelica" aria-hidden="true">›</span>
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
        </a>
      </nav>

      <div class="sporedni-red">
        <nav class="sporedna-navigacija" aria-label="Napredak i pomoć">
          <a
            href="/misije"
            class="sporedni-precac"
            data-testid="naslovnica-misije"
            aria-label={`Misije, ${misijeAria}`}
            onclick={() =>
              zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'misije', izvor: 'naslovnica' })}
          >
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
                <small
                  class="sporedni-precac__podnaslov"
                  class:sporedni-precac__podnaslov--teaser={teaserMisije}
                  data-testid="naslovnica-misije-labela"
                >
                  {#if teaserMisije}
                    {TEASER_MISIJE_GOSTA}
                  {:else}
                    <span class="sporedni-precac__broj">{misijeBroj}</span>
                    {' '}
                    <span class="sporedni-precac__jedinica">{misijeJedinica}</span>
                  {/if}
                </small>
              </span>
            </span>
          </a>
          <a
            href="/kolekcija"
            class="sporedni-precac"
            data-testid="naslovnica-kolekcija"
            aria-label={kolekcijaAria}
            onclick={() =>
              zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'kolekcija', izvor: 'naslovnica' })}
          >
            <span class="sporedni-precac__ikona">
              <img src="/ikone/08-pravila.webp" alt="" width="48" height="48" />
            </span>
            <span class="sporedni-precac__tekst">
              <span class="sporedni-precac__naslov">Kolekcija</span>
              <span class="sporedni-precac__statistika">
                <small
                  class="sporedni-precac__podnaslov"
                  class:sporedni-precac__podnaslov--teaser={teaserKolekcije}
                  data-testid="naslovnica-kolekcija-labela"
                >
                  {#if teaserKolekcije}
                    {TEASER_KOLEKCIJE_GOSTA}
                  {:else}
                    <span class="sporedni-precac__broj">{kolekcijaBrojTekst}</span>{#if kolekcijaJedinica}
                      {' '}
                      <span class="sporedni-precac__jedinica">{kolekcijaJedinica}</span>
                    {/if}
                  {/if}
                </small>
              </span>
            </span>
          </a>
          <a
            href="/dostignuca"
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
            <span class="sporedni-precac__ikona">
              <img src="/ikone/27-zvjezdica-puna.webp" alt="" width="48" height="48" />
            </span>
            <span class="sporedni-precac__tekst">
              <span class="sporedni-precac__naslov">Dostignuća</span>
              <span class="sporedni-precac__statistika">
                <small
                  class="sporedni-precac__podnaslov"
                  class:sporedni-precac__podnaslov--teaser={teaserDostignuca}
                  data-testid="naslovnica-dostignuca-labela"
                >
                  {#if teaserDostignuca}
                    {TEASER_DOSTIGNUCA_GOSTA}
                  {:else}
                    <span class="sporedni-precac__broj">{dostignucaBrojTekst}</span>
                  {/if}
                </small>
              </span>
            </span>
          </a>
        </nav>
      </div>

      <div class="brze-postavke-blok">
        <BrzePostavke />
      </div>

      <section
        class="naslovnica-ocjena"
        aria-label={data.ocjena
          ? `Prosječna ocjena igrača ${tekstProsjeka(data.ocjena.prosjek)} od 5, ${data.ocjena.brojOcjena} ${oblikOcjena(data.ocjena.brojOcjena)}`
          : 'Ocijeni igru'}
        data-testid="naslovnica-ocjena"
      >
        {#if data.ocjena}
          {@const ocjena = data.ocjena}
          <p class="naslovnica-ocjena__sazetak">
            <span class="naslovnica-ocjena__broj">{tekstProsjeka(ocjena.prosjek)}</span>
            <span class="naslovnica-ocjena__zvjezdice" aria-hidden="true">
              {#each [1, 2, 3, 4, 5] as zvjezdica (zvjezdica)}
                <img
                  src={zvjezdica <= Math.round(ocjena.prosjek) ? '/ikone/27-zvjezdica-puna.webp' : '/ikone/26-zvjezdica-prazna.webp'}
                  alt=""
                  width="22"
                  height="22"
                />
              {/each}
            </span>
            <span class="naslovnica-ocjena__broj-tekst">({ocjena.brojOcjena} {oblikOcjena(ocjena.brojOcjena)})</span>
          </p>
        {/if}
        <a
          class="naslovnica-ocjena__cta"
          href="/povratne-informacije"
          onclick={() =>
            zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'povratne-informacije', izvor: 'naslovnica' })}
        >Ocijeni igru</a>
      </section>
    </div>
  </section>

  <div class="naslovnica-donji">
    <section class="naslovnica-faq" aria-label="Kako se igra Kaladont" data-testid="naslovnica-faq">
      <NaslovnicaVodic istaknute={data.istaknute} />
    </section>
  </div>

  <div class="landing-prostor landing-prostor--dolje" aria-hidden="true"></div>

  <footer class="landing-footer">
    <div class="podnozje-red">
      <span class="podnozje-lijevo">
        {#if NAJNOVIJE_IZDANJE}
          <span class="zadnje-azuriranje">
            <span class="azurirano-datum">
              Ažurirano
              <time datetime={NAJNOVIJE_IZDANJE.objavljeno}>{NAJNOVIJE_IZDANJE.datumHr}</time>
              <span class="razdjelnik" aria-hidden="true">·</span>
            </span>
            <a
              class="sto-je-novo"
              href="/novosti"
              onclick={() =>
                zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'novosti', izvor: 'footer' })}
            >Što je novo?</a>
          </span>
        {/if}
      </span>
      <span class="podnozje-desno">
        <a href="/uvjeti">Uvjeti</a>
        <span class="razdjelnik" aria-hidden="true">·</span>
        <a href="/privatnost">Privatnost</a>
      </span>
    </div>
    <p class="copyright">© {godinaCopyright} Kaladont.hr</p>
  </footer>
</main>
{/if}

<PopupBrzaIgra
  otvoren={popupBrzaIgraOtvoren}
  izvor="naslovnica"
  onZatvori={zatvoriPopupBrzeIgre}
  onOdaberi={odaberiFormatBrzeIgre}
/>

<style>
  /* Jače od .landing grida: inače se kartica rastegne u visoku žutu pilulu. */
  .landing.tutorial-gate {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: 0;
    min-height: 100vh;
    min-height: 100dvh;
    padding: max(20px, env(safe-area-inset-top)) 16px 24px;
  }
  .tutorial-gate-naslov {
    margin: 0;
    color: var(--boja-tekst-osnovni);
    font-family: var(--font-naslov);
    font-size: clamp(32px, 7vw, 56px);
    font-weight: 800;
    line-height: 1;
    letter-spacing: 0.02em;
    text-align: center;
  }
  .tutorial-gate-sredina {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 20px;
    width: 100%;
  }
  .tutorial-gate-racun {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    text-align: center;
  }
  .tutorial-gate-racun p {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-size: 0.95rem;
    line-height: 1.4;
  }
  .tutorial-gate-racun a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .landing.tutorial-gate .tutorial-gate-kartica {
    width: min(100%, var(--sirina-grida));
    max-width: var(--sirina-grida);
    margin-inline: auto;
    text-align: left;
  }
  .tutorial-gate-kartica .stavka-sadrzaj {
    grid-template-columns: minmax(0, 1fr);
  }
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

  .navigacijska-stavka {
    position: relative;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    padding: var(--padding-stavke);
    border: 1px solid var(--boja-plocica-obrub);
    border-radius: var(--radijus-stavke);
    background: var(--boja-plocica);
    box-shadow: var(--sjena-stavke);
    color: var(--boja-plocica-tekst);
    font: inherit;
    text-decoration: none;
    cursor: pointer;
    transition: transform 180ms ease, border-color 180ms ease, box-shadow 180ms ease;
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
    transition: transform 180ms ease;
  }

  .navigacijska-stavka.primarna {
    grid-template-columns: minmax(0, 1fr);
    align-items: stretch;
    gap: 16px;
    min-height: 112px;
    padding: 20px;
    border-color: transparent;
    background: var(--boja-zuta-krema);
    color: #1a1815;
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

    .navigacijska-stavka.primarna {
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
    .navigacijska-stavka:hover {
      transform: translateY(-2px);
      border-color: color-mix(in srgb, var(--boja-mint) 55%, var(--boja-plocica-obrub));
      box-shadow: var(--sjena-stavke-hover);
    }

    .navigacijska-stavka:hover .strelica {
      transform: translateX(3px);
    }

    .navigacijska-stavka.primarna:hover {
      border-color: transparent;
    }

    .sporedni-precac:hover {
      color: var(--boja-akcent-tekst);
      background: var(--boja-povrsina-2);
      border-color: color-mix(in srgb, #fff 20%, transparent);
    }

    :global(html[data-tema='svijetla']) .sporedni-precac:hover {
      background: color-mix(in srgb, var(--boja-mint) 12%, transparent);
      border-color: color-mix(in srgb, var(--boja-mint) 34%, transparent);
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
    color: var(--boja-tekst-sekundarni);
    font-family: var(--font-tijelo);
    font-size: 16px;
    font-weight: 700;
    line-height: 1.25;
    text-align: center;
    text-decoration: none;
    transition: background-color 180ms ease, border-color 180ms ease, color 180ms ease;
  }

  :global(html[data-tema='svijetla']) .sporedni-precac {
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

  .sporedni-precac__podnaslov--teaser {
    white-space: normal;
    text-align: center;
    max-width: 11.5rem;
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

  .naslovnica-donji {
    position: relative;
    z-index: 1;
    width: min(100%, var(--sirina-grida));
    margin: 28px 0 20px;
    display: grid;
    gap: 28px;
  }

  .naslovnica-faq {
    position: relative;
    z-index: 1;
    width: 100%;
    margin: 0;
    display: grid;
    gap: 8px;
  }

  .naslovnica-ocjena {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px 16px;
    width: min(100%, var(--sirina-grida));
    margin: 4px 0 0;
  }

  .naslovnica-ocjena__sazetak {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
    margin: 0;
  }

  .naslovnica-ocjena__broj {
    font-family: var(--font-naslov);
    font-size: 1.7rem;
    line-height: 1;
    color: var(--boja-tekst-naslov);
  }

  .naslovnica-ocjena__zvjezdice {
    display: inline-flex;
    gap: 2px;
  }

  .naslovnica-ocjena__zvjezdice img {
    width: 20px;
    height: 20px;
    object-fit: contain;
  }

  .naslovnica-ocjena__broj-tekst {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  .naslovnica-ocjena__cta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 10px 22px;
    border: 0;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-family: var(--font-naslov);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-decoration: none;
  }

  .naslovnica-ocjena__cta:hover {
    filter: brightness(1.05);
  }

  .landing-footer {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    width: min(100%, var(--sirina-grida));
    text-align: left;
  }

  .podnozje-red {
    margin: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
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
    gap: 4px 8px;
    min-width: 0;
  }

  .podnozje-lijevo {
    justify-content: flex-start;
  }

  .podnozje-desno {
    flex: 0 0 auto;
    justify-content: flex-end;
  }

  .copyright {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    text-align: center;
    white-space: nowrap;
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

  .landing-footer,
  .landing-footer a,
  .podnozje-red,
  .copyright {
    font-size: var(--tekst-sitni);
  }

  .landing-footer a {
    display: inline-flex;
    align-items: center;
    padding: clamp(4px, 1dvh, 8px) 2px;
    border: 0;
    background: transparent;
    color: var(--boja-tekst-sekundarni);
    font: inherit;
    font-size: inherit;
    text-decoration: underline;
    cursor: pointer;
    white-space: nowrap;
  }

  .landing-footer a:hover { color: var(--boja-akcent-tekst); }

  @media (min-width: 1000px) {
    .landing {
      /* Praznina ispod logotipa = praznina iznad podnožja. Logo je viši od retka podnožja, pa gornji red to nadoknađuje. */
      --header-dno: 82px;
      --footer-visina: 37px;
      --footer-rub: 12px;
      --header-clearance: 84px;
      --razmak-header-profil: 32px;
      --landing-padding-dolje: var(--footer-rub);
      display: grid;
      grid-template-rows:
        minmax(calc(var(--footer-visina) + var(--footer-rub)), 1fr)
        auto
        auto
        auto;
      align-items: stretch;
      justify-items: center;
      padding-top: calc(var(--header-dno) - var(--footer-visina) - var(--footer-rub));
      padding-bottom: 0;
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

    .izbornik {
      grid-row: 2;
    }

    .landing-prostor {
      display: none;
    }

    .izbornik,
    .navigacijski-blok {
      gap: 24px;
    }

    .profil-red {
      align-items: stretch;
      width: 100%;
      /* Dodatni razmak ispod absolute headera, samo na desktopu. */
      margin-top: 50px;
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

    .naslovnica-donji {
      grid-row: 3;
      margin-top: 8px;
    }

    .landing-footer {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
      grid-row: 4;
      align-items: center;
      align-self: end;
      justify-self: center;
      width: min(100%, var(--sirina-grida));
      margin-bottom: var(--footer-rub);
      text-align: left;
    }

    .podnozje-red {
      display: contents;
    }

    .podnozje-lijevo {
      grid-column: 1;
      justify-self: start;
    }

    .copyright {
      grid-column: 2;
      grid-row: 1;
      width: auto;
      margin: 0;
      padding: 0;
      border-radius: 0;
      background: transparent;
      color: var(--boja-tekst-sekundarni);
    }

    .podnozje-desno {
      grid-column: 3;
      justify-self: end;
    }

    .zadnje-azuriranje {
      justify-content: flex-start;
    }

    .glavna-navigacija {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      align-items: stretch;
    }

    .navigacijska-stavka {
      min-height: 116px;
      height: 100%;
      box-sizing: border-box;
    }

    .navigacijska-stavka.primarna {
      grid-column: 1 / -1;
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
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
      min-height: 80px;
      padding: 12px 16px;
      font-size: 15px;
      text-align: left;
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

    .navigacijska-stavka {
      min-height: 84px;
    }

    .navigacijska-stavka.primarna {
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

    .navigacijska-stavka:not(.primarna) {
      min-height: 0;
      box-sizing: border-box;
    }

    .navigacijska-stavka:not(.primarna) .stavka-tekst small {
      display: none;
    }

    .landing-footer,
    .podnozje-red,
    .copyright {
      font-size: 13px;
      line-height: 1.3;
    }

    .landing-footer {
      flex-direction: row;
      flex-wrap: nowrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      max-width: 100%;
      overflow-x: clip;
    }

    .azurirano-datum {
      display: none;
    }

    .podnozje-red {
      flex: 1 1 auto;
      align-items: center;
      justify-content: flex-start;
      flex-wrap: nowrap;
      gap: 0 6px;
      min-width: 0;
      max-width: none;
    }

    .podnozje-lijevo,
    .podnozje-desno,
    .zadnje-azuriranje {
      display: inline-flex;
      flex: 0 0 auto;
      flex-wrap: nowrap;
      justify-content: flex-start;
      min-width: 0;
    }

    .podnozje-desno::before {
      content: '·';
      margin-right: 6px;
      color: color-mix(in srgb, var(--boja-tekst-sekundarni) 70%, transparent);
    }

    .copyright {
      flex: 0 0 auto;
      width: auto;
      max-width: none;
      margin: 0;
      padding: 0;
      border-radius: 0;
      background: transparent;
      color: var(--boja-tekst-sekundarni);
      text-align: right;
      white-space: nowrap;
    }

    .landing-footer a {
      padding: 4px 1px;
      font-size: 13px;
      line-height: 1.3;
      white-space: nowrap;
    }
  }

  @media (max-width: 389px) {
    .landing {
      --font-stavke: 20px;
      --font-opisa: 18px;
      --padding-stavke: 16px 18px;
    }

    .landing-footer,
    .podnozje-red,
    .copyright,
    .landing-footer a {
      font-size: 10px;
    }

    /* Uski mobitel: kartice napretka jedna ispod druge, sadržaj u redu. */
    .sporedna-navigacija {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }

    .sporedni-precac {
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      gap: 10px;
      min-height: 0;
      padding: 10px 12px;
      text-align: left;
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
    .navigacijska-stavka,
    .strelica,
    .sporedni-precac {
      transition: none;
    }

    .navigacijska-stavka:hover .strelica {
      transform: none;
    }
  }

  :global(html[data-tema='svijetla']) .landing {
    --sjena-stavke: 0 1px 4px rgb(38 34 27 / 8%);
    --sjena-stavke-hover: 0 4px 14px rgb(38 34 27 / 12%);
  }
</style>
