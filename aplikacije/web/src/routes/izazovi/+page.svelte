<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import type {
    AgregatLevelaIzazovaDto,
    FormatIzazova,
    IdIzazova,
    LevelIzazova,
    OdgovorKatalogaIzazova,
    IzazovDanaDto,
    PocetakPartije,
    PotvrdaIzazova,
    RundaOtvorena,
    StanjePartije,
    StavkaKatalogaIzazovaDto,
  } from 'zajednicko';
  import {
    FORMATI_IZAZOVA,
    NAZIVI_FORMATA_IZAZOVA,
    NAZIVI_LEVELA_IZAZOVA,
  } from 'zajednicko';
  import { dohvatiSocket } from '$lib/socket.js';
  import {
    obavijestOZauzetojSobi,
    ponistiNastavakNakonSobe,
    zabiljeziNastavakNakonSobe,
    zatvoriDijalogZauzeteSobe,
  } from '$lib/zauzeta-privatna-soba.js';
  import {
    emitirajIzlazakIzPrivatneSobe,
    jePrivatnaPartijaJosAktivna,
    trebaNapustitiPrivatnuSobuPriOdlasku,
  } from '$lib/privatna-soba-izlazak.js';
  import { dohvatiStanjeIgre, pokreniSlusateljeIgre } from '$lib/stanje-igre.svelte.js';
  import { aktivirajAudio, zagrijGameplayZvukove } from '$lib/audio-manager.js';
  import { idiNaPartiju, preloadKodaRutePartije } from '$lib/navigacija-partija.js';
  import {
    ApiGreska,
    dohvatiKatalogIzazova,
    noviRequestIdIzazova,
    parsirajLevelIzUrl,
    porukaZaKodIzazova,
    spremiZadnjiChallengeId,
    zadaniLevelIzazova,
  } from '$lib/izazovi-klijent.js';
  import { ChevronLeft, ChevronRight } from 'lucide-svelte';
  import GumbPodijeli from '$lib/komponente/GumbPodijeli.svelte';
  import KarticaIzazovDana from '$lib/komponente/KarticaIzazovDana.svelte';
  import { stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import MapaIzazova from '$lib/komponente/izazovi/MapaIzazova.svelte';
  import PregledIzazova from '$lib/komponente/izazovi/PregledIzazova.svelte';
  import { tekstDijeljenjaIzazovaUkupno } from '$lib/dijeljenje/indeks.js';
  import {
    ariaTekstNapretkaLevela,
    postotakNapretka,
    tekstSljedecegUnlocka,
    tekstZvjezdicaIzazivaca,
  } from '$lib/izazov-mapa.js';

  let startPokusaj = 0;
  /** Pokušaj za koji je ACK (rezerviran/pokrenut ili VEC_U_PARTIJI) već prošao. */
  let ackZaPokusaj = 0;
  let prijelazPokrenut = false;

  function idiNaPartijuIzazova(partijaId: string, izvor: string, deadlineIso?: string) {
    // Trajna ruta /izazovi ostaje u historyju — Back nakon igre vraća na izazove (#208).
    const lokalniPokusaj = startPokusaj;
    prijelazPokrenut = true;
    idiNaPartiju(partijaId, {
      izvor,
      ...(deadlineIso ? { deadlineIso } : {}),
      onGreska: () => {
        if (startPokusaj !== lokalniPokusaj) return;
        prijelazPokrenut = false;
        startUTijeku = false;
        startPoruka = 'Prijelaz na partiju nije uspio. Pokušaj ponovno.';
      },
    });
  }

  const UKUPNO_IZAZOVA = 60;

  const igra = dohvatiStanjeIgre();

  let odgovor = $state<OdgovorKatalogaIzazova | null>(null);
  let ucitava = $state(true);
  let greska = $state<string | null>(null);
  let odabraniLevel = $state<LevelIzazova>(1);
  let indeksKlizaca = $state(0);
  let klizac = $state<HTMLDivElement | undefined>(undefined);
  /** Dok traje programski pomak, sigurnosna mreža ne vraća traku. */
  let ciljPomaka: number | null = null;
  let zadnjiScrollLijevo = -1;
  let cekanjaCilja = 0;
  let tajmerCilja: ReturnType<typeof setTimeout> | null = null;
  let levelObavijest = $state<string | null>(null);

  /** Kratki prikaz protivnika po razini. Ne otkriva unutarnje postotke. */
  const OPISI_PROTIVNIKA: Record<LevelIzazova, string> = {
    1: 'Često ne zna nastavak i ostavlja lakše riječi.',
    2: 'Igra pouzdano, ali još zna zastati.',
    3: 'Rijetko griješi i teže ga je istjerati.',
    4: 'Gotovo uvijek zna odgovor i zatvara puteve.',
  };
  const LOKATIV_RAZINE: Record<LevelIzazova, string> = {
    1: 'Početniku',
    2: 'Iskusnom',
    3: 'Majstoru',
    4: 'Velemajstora',
  };
  let startUTijeku = $state(false);
  let pregledKartica = $state<StavkaKatalogaIzazovaDto | null>(null);
  let startPoruka = $state<string | null>(null);
  let timeoutPotvrde: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;

  const aktivni = $derived(odgovor?.napredak.aktivniPokusaj ?? null);
  const dnevni = $derived(odgovor?.dnevni ?? null);
  const jeGost = $derived(stanjeProfila.profil?.vrsta === 'gost');
  let startDnevni = $state(false);
  const omogucen = $derived(odgovor?.omogucen === true);
  const leveli = $derived(odgovor?.napredak.leveli ?? []);
  const prikazani = $derived(leveli[indeksKlizaca] ?? null);
  const prikazaniLevel = $derived(prikazani?.level ?? odabraniLevel);
  const prikazZakljucan = $derived(prikazani?.status === 'zakljucan');
  const prethodnaRazina = $derived(
    prikazani && prikazani.level > 1
      ? (prikazani.level - 1) as LevelIzazova
      : null,
  );
  const aktivniAgregat = $derived(leveli.find((L) => L.level === prikazaniLevel) ?? null);
  const ukupnoZavrseno = $derived(odgovor?.napredak.zavrseniChallengeIds.length ?? 0);
  const ukupnoPostotak = $derived(Math.round((ukupnoZavrseno / UKUPNO_IZAZOVA) * 100));
  const tekstDijeljenjaUkupnihIzazova = $derived(
    ukupnoZavrseno > 0
      ? tekstDijeljenjaIzazovaUkupno({ zavrseno: ukupnoZavrseno, ukupno: UKUPNO_IZAZOVA })
      : '',
  );
  const zvjezdiceIzazivaca = $derived(odgovor?.napredak.izazivacZvjezdice ?? 0);
  const milestoneNagrade = $derived(odgovor?.napredak.milestoneNagrade ?? []);
  const tekstUnlocka = $derived(
    aktivniAgregat && odgovor
      ? tekstSljedecegUnlocka(odgovor.katalog, aktivniAgregat)
      : null,
  );

  const karticePoFormatu = $derived(((): {
    format: FormatIzazova;
    naziv: string;
    zavrseno: number;
    kartice: StavkaKatalogaIzazovaDto[];
  }[] => {
    const katalog = odgovor?.katalog ?? [];
    const agregati = aktivniAgregat?.formati ?? [];
    return FORMATI_IZAZOVA.map((format) => {
      const agregat = agregati.find((f) => f.format === format);
      const kartice = katalog
        .filter((s) => s.level === prikazaniLevel && s.format === format)
        .sort((a, b) => a.redoslijedUFormatu - b.redoslijedUFormatu);
      return {
        format,
        naziv: agregat?.naziv ?? NAZIVI_FORMATA_IZAZOVA[format],
        zavrseno: agregat?.zavrseno ?? 0,
        kartice,
      };
    });
  })());

  async function ucitaj() {
    ucitava = true;
    greska = null;
    try {
      odgovor = await dohvatiKatalogIzazova();
      primijeniLevelIzUrl(odgovor.napredak.leveli);
    } catch (e) {
      greska =
        e instanceof ApiGreska
          ? porukaZaKodIzazova(e.kod, e.message)
          : 'Katalog izazova trenutačno nije dostupan.';
      odgovor = null;
    } finally {
      ucitava = false;
    }
  }

  function levelJeOtkljucan(level: LevelIzazova, lista: AgregatLevelaIzazovaDto[]): boolean {
    return lista.find((L) => L.level === level)?.status !== 'zakljucan';
  }

  function primijeniLevelIzUrl(lista: AgregatLevelaIzazovaDto[]) {
    const zatrazeni = parsirajLevelIzUrl($page.url.searchParams.get('level'));
    const zadani = zadaniLevelIzazova(lista);
    if (zatrazeni && levelJeOtkljucan(zatrazeni, lista)) {
      odabraniLevel = zatrazeni;
      levelObavijest = null;
      uskladiKlizac(zatrazeni, lista);
      sinkronizirajUrl(zatrazeni, false);
      return;
    }
    if (zatrazeni && !levelJeOtkljucan(zatrazeni, lista)) {
      odabraniLevel = zadani;
      levelObavijest = `Level ${zatrazeni} još nije otključan — prikazujem ${NAZIVI_LEVELA_IZAZOVA[zadani]}.`;
      uskladiKlizac(zadani, lista);
      sinkronizirajUrl(zadani, true);
      return;
    }
    odabraniLevel = zadani;
    levelObavijest = null;
    uskladiKlizac(zadani, lista);
    sinkronizirajUrl(zadani, true);
  }

  function uskladiKlizac(level: LevelIzazova, lista: AgregatLevelaIzazovaDto[]) {
    const i = lista.findIndex((L) => L.level === level);
    indeksKlizaca = i >= 0 ? i : 0;
    void poravnajKlizac(indeksKlizaca, false);
  }

  async function poravnajKlizac(indeks: number, glatko: boolean) {
    await tick();
    if (!klizac?.clientWidth) {
      ciljPomaka = null;
      otkaziTajmerCilja();
      return;
    }
    const lijevo = indeks * klizac.clientWidth;
    if (Math.abs(klizac.scrollLeft - lijevo) < 2) {
      ciljPomaka = null;
      otkaziTajmerCilja();
      return;
    }
    ciljPomaka = indeks;
    zadnjiScrollLijevo = klizac.scrollLeft;
    cekanjaCilja = 0;
    zakaziOtpustanjeCilja(indeks);
    klizac.scrollTo({
      left: lijevo,
      behavior: glatko && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant',
    });
  }

  function otkaziTajmerCilja() {
    if (tajmerCilja) clearTimeout(tajmerCilja);
    tajmerCilja = null;
  }

  /** Ako se glatki pomak prekine, zastavica ne smije ostati zauvijek. */
  function zakaziOtpustanjeCilja(cilj: number) {
    otkaziTajmerCilja();
    tajmerCilja = setTimeout(() => {
      tajmerCilja = null;
      if (ciljPomaka !== cilj || !klizac?.clientWidth) return;
      const lijevo = klizac.scrollLeft;
      const ciljLijevo = cilj * klizac.clientWidth;
      if (Math.abs(lijevo - ciljLijevo) < 2) {
        ciljPomaka = null;
        cekanjaCilja = 0;
        return;
      }
      if (Math.abs(lijevo - zadnjiScrollLijevo) > 1 && cekanjaCilja < 8) {
        cekanjaCilja += 1;
        zadnjiScrollLijevo = lijevo;
        zakaziOtpustanjeCilja(cilj);
        return;
      }
      cekanjaCilja = 0;
      ciljPomaka = null;
      void poravnajKlizac(indeksKlizaca, false);
    }, 800);
  }

  /** Kotačić ili fokus ne smiju promijeniti razinu. Ne dira glatki programski pomak. */
  function osigurajPoravnanjeKlizaca() {
    if (!klizac?.clientWidth || ciljPomaka !== null) return;
    const ciljLijevo = indeksKlizaca * klizac.clientWidth;
    if (Math.abs(klizac.scrollLeft - ciljLijevo) < 2) return;
    void poravnajKlizac(indeksKlizaca, false);
  }

  function poravnajNaSirinu(element: HTMLElement) {
    let sirina = element.clientWidth;
    const promatrac = new ResizeObserver(() => {
      const nova = element.clientWidth;
      if (nova === sirina) return;
      sirina = nova;
      void poravnajKlizac(indeksKlizaca, false);
    });
    promatrac.observe(element);
    return () => {
      promatrac.disconnect();
    };
  }

  function pomakniLevel(smjer: -1 | 1) {
    const cilj = indeksKlizaca + smjer;
    if (cilj < 0 || cilj >= leveli.length) return;
    indeksKlizaca = cilj;
    const level = leveli[cilj];
    if (level && level.status !== 'zakljucan') odaberiLevel(level.level);
    void poravnajKlizac(cilj, true);
  }

  function naScrollKlizaca() {
    if (!klizac?.clientWidth) return;
    if (ciljPomaka !== null) {
      const ciljLijevo = ciljPomaka * klizac.clientWidth;
      if (Math.abs(klizac.scrollLeft - ciljLijevo) >= 2) return;
      otkaziTajmerCilja();
      ciljPomaka = null;
      cekanjaCilja = 0;
      return;
    }
    osigurajPoravnanjeKlizaca();
  }

  function naKrajScrollaKlizaca() {
    naScrollKlizaca();
  }

  function sinkronizirajUrl(level: LevelIzazova, replace: boolean) {
    const url = new URL($page.url);
    if (url.searchParams.get('level') === String(level)) return;
    url.searchParams.set('level', String(level));
    void goto(`${url.pathname}?${url.searchParams.toString()}`, {
      replaceState: replace,
      keepFocus: true,
      noScroll: true,
    });
  }

  function odaberiLevel(level: LevelIzazova) {
    if (!odgovor) return;
    if (!levelJeOtkljucan(level, odgovor.napredak.leveli)) return;
    odabraniLevel = level;
    levelObavijest = null;
    sinkronizirajUrl(level, false);
  }

  function pokreniKarticu(kartica: StavkaKatalogaIzazovaDto) {
    if (startUTijeku || kartica.status === 'zakljucan') return;
    zapocni(kartica.id);
  }

  function otvoriCvor(kartica: StavkaKatalogaIzazovaDto) {
    if (startUTijeku || kartica.status === 'zakljucan') return;
    pregledKartica = kartica;
  }

  function zatvoriPregled() {
    pregledKartica = null;
  }

  function otvoriDnevniPregled(dto: IzazovDanaDto) {
    const stavka = odgovor?.katalog.find((s) => s.id === dto.challengeId);
    if (!stavka) return;
    pregledKartica = stavka;
    startDnevni = true;
  }

  function igrajDnevni() {
    if (!dnevni || startUTijeku) return;
    otvoriDnevniPregled(dnevni);
  }

  function zapocniIzPregleda() {
    const kartica = pregledKartica;
    if (!kartica) return;
    const dnevniStart = startDnevni && dnevni?.challengeId === kartica.id;
    pregledKartica = null;
    if (dnevniStart) {
      zapocni(kartica.id, true);
      return;
    }
    pokreniKarticu(kartica);
  }

  function zapocni(challengeId: IdIzazova, dnevniStart = false) {
    if (startUTijeku) return;
    startDnevni = dnevniStart;
    if (!omogucen) {
      startPoruka = 'Izazovi još nisu dostupni.';
      return;
    }
    startPokusaj += 1;
    const lokalniPokusaj = startPokusaj;
    ackZaPokusaj = 0;
    prijelazPokrenut = false;
    startUTijeku = true;
    startPoruka = null;
    spremiZadnjiChallengeId(challengeId);
    igra.izazovChallengeId = challengeId;
    const socket = dohvatiSocket();
    if (timeoutPotvrde) clearTimeout(timeoutPotvrde);
    timeoutPotvrde = setTimeout(() => {
      if (startPokusaj !== lokalniPokusaj) return;
      startUTijeku = false;
      startPoruka = 'Poslužitelj ne odgovara. Pokušaj ponovno.';
    }, 10_000);
    const potvrda: PotvrdaIzazova = (ishod) => {
      if (startPokusaj !== lokalniPokusaj) return;
      if (ishod.rezerviran) {
        // ACK rezervacije — socket događaji smiju navigirati samo za ovaj pokušaj.
        ackZaPokusaj = lokalniPokusaj;
        if (ishod.partijaId && ishod.pokrenut) {
          // Valjana dodjela — ugasi ACK timeout; pending ostaje do navigacije/unmounta.
          if (timeoutPotvrde) clearTimeout(timeoutPotvrde);
          timeoutPotvrde = null;
          idiNaPartijuIzazova(ishod.partijaId, 'izazov_ack');
          return;
        }
        if (ishod.pokrenut === false) {
          if (timeoutPotvrde) clearTimeout(timeoutPotvrde);
          timeoutPotvrde = null;
          ackZaPokusaj = 0;
          startUTijeku = false;
          startPoruka =
            ishod.status === 'tehnicki_prekinuto'
              ? 'Izazov se nije mogao pokrenuti. Pokušaj ponovno.'
              : 'Igra još nije krenula. Pokušaj ponovno ili osvježi mapu.';
          void ucitaj();
          return;
        }
        return;
      }
      if (timeoutPotvrde) clearTimeout(timeoutPotvrde);
      timeoutPotvrde = null;
      if (ishod.kod === 'VEC_U_SOBI') {
        startUTijeku = false;
        zabiljeziNastavakNakonSobe(() => zapocni(challengeId));
        obavijestOZauzetojSobi();
        return;
      }
      if (ishod.kod === 'VEC_U_PARTIJI' && igra.partijaId) {
        ackZaPokusaj = lokalniPokusaj;
        startUTijeku = true;
        idiNaPartijuIzazova(igra.partijaId, 'izazov_vec_u_partiji');
        return;
      }
      startUTijeku = false;
      startPoruka = porukaZaKodIzazova(ishod.kod, ishod.poruka);
    };
    socket.emit(
      'izazov:zapocni',
      { challengeId, requestId: noviRequestIdIzazova(), ...(startDnevni ? { dnevni: true } : {}) },
      potvrda,
    );
  }

  function nastaviAktivni() {
    if (!aktivni?.partijaId) {
      void ucitaj();
      return;
    }
    spremiZadnjiChallengeId(aktivni.challengeId);
    igra.izazovChallengeId = aktivni.challengeId;
    idiNaPartijuIzazova(aktivni.partijaId, 'izazov_nastavi');
  }

  onMount(() => {
    preloadKodaRutePartije();
    zagrijGameplayZvukove();
    pokreniSlusateljeIgre();
    aktivirajAudio();
    zatvoriDijalogZauzeteSobe();
    ponistiNastavakNakonSobe();
    const privatna = Boolean(igra.jePrivatna || igra.kraj?.jePrivatna);
    const zivaPrivatnaPartija = jePrivatnaPartijaJosAktivna({
      jePrivatna: privatna,
      partijaId: igra.partijaId,
      imaKraj: Boolean(igra.kraj),
      statusSpremanja: igra.statusSpremanja,
    });
    if (
      trebaNapustitiPrivatnuSobuPriOdlasku({
        jePrivatna: privatna,
        zivaPrivatnaPartija,
        kodSobe: igra.kraj?.kodSobe ?? igra.kodSobe,
        odredistePathname: '/izazovi',
      })
    ) {
      emitirajIzlazakIzPrivatneSobe((dogadaj) => dohvatiSocket().emit(dogadaj));
    }
    void ucitaj().then(() => {
      if ($page.url.searchParams.get('dnevni') === '1' && odgovor?.dnevni) {
        otvoriDnevniPregled(odgovor.dnevni);
        return;
      }
      const zatrazeni = $page.url.searchParams.get('zapocni');
      if (zatrazeni && odgovor) {
        const stavka = odgovor.katalog.find((s) => s.id === zatrazeni);
        if (stavka) {
          if (levelJeOtkljucan(stavka.level, odgovor.napredak.leveli)) {
            odabraniLevel = stavka.level;
            uskladiKlizac(stavka.level, odgovor.napredak.leveli);
            sinkronizirajUrl(stavka.level, true);
          }
          otvoriCvor(stavka);
        }
      }
    });

    const socket = dohvatiSocket();
    const naPocetak = (pocetak: PocetakPartije) => {
      if (pocetak.kontekst !== 'izazov') return;
      if (!startUTijeku) return;
      if (startPokusaj !== ackZaPokusaj) return;
      if (timeoutPotvrde) clearTimeout(timeoutPotvrde);
      timeoutPotvrde = null;
      // Pending ostaje aktivan do unmounta / onGreska — kartice se ne otključavaju prije goto.
      idiNaPartijuIzazova(pocetak.partijaId, 'izazov_pocetak', pocetak.pocetakIso ?? undefined);
    };
    const naStanje = (stanje: StanjePartije) => {
      if (stanje.kontekst === 'izazov' && !stanje.zavrsena) {
        if (!startUTijeku) return;
        if (startPokusaj !== ackZaPokusaj) return;
        if (timeoutPotvrde) clearTimeout(timeoutPotvrde);
        timeoutPotvrde = null;
        idiNaPartijuIzazova(
          stanje.partijaId,
          'izazov_stanje',
          igra.pocetakPartijeIso ?? undefined,
        );
      }
    };
    const naRundu = (_runda: RundaOtvorena) => {
      if (igra.kontekst === 'izazov' && igra.partijaId) {
        if (!startUTijeku) return;
        if (startPokusaj !== ackZaPokusaj) return;
        if (timeoutPotvrde) clearTimeout(timeoutPotvrde);
        timeoutPotvrde = null;
        idiNaPartijuIzazova(
          igra.partijaId,
          'izazov_runda',
          igra.pocetakPartijeIso ?? undefined,
        );
      }
    };
    socket.on('partija:pocetak', naPocetak);
    socket.on('partija:stanje', naStanje);
    socket.on('partija:runda-otvorena', naRundu);

    pollTimer = setInterval(() => {
      if (aktivni && !aktivni.partijaId) void ucitaj();
    }, 4_000);

    return () => {
      socket.off('partija:pocetak', naPocetak);
      socket.off('partija:stanje', naStanje);
      socket.off('partija:runda-otvorena', naRundu);
    };
  });

  onDestroy(() => {
    if (timeoutPotvrde) clearTimeout(timeoutPotvrde);
    timeoutPotvrde = null;
    if (pollTimer) clearInterval(pollTimer);
    otkaziTajmerCilja();
    // Invalidiraj zakašnjele ACK/socket handlere. Uspješan odlazak na partiju
    // ne gasi pending kroz cleanup (goto već u tijeku / gotov).
    startPokusaj += 1;
    ackZaPokusaj = 0;
    if (!prijelazPokrenut) {
      startUTijeku = false;
    }
  });
</script>

<svelte:head>
  <title>Izazovi | Kaladont</title>
</svelte:head>

<main class="izazovi-stranica">
  <header class="naslov">
    <h1>Izazovi</h1>
    <p class="podnaslov">Pobijedi izazove i otključaj nove razine, dostignuća i nagrade.</p>
  </header>

  {#if odgovor && !omogucen}
    <p class="banner-info" role="status" data-testid="izazov-u-pripremi">
      Izazovi su u pripremi — možeš pregledati karte, ali start još nije otvoren.
    </p>
  {/if}

  {#if aktivni}
    <div class="banner-aktivni" role="status" data-testid="izazov-aktivni">
      <p>
        Aktivan pokušaj: <strong>{aktivni.challengeId}</strong>
        {#if aktivni.status === 'rezerviran'}(priprema…){:else}(u tijeku){/if}
      </p>
      {#if aktivni.partijaId}
        <button type="button" class="primarni-gumb" onclick={nastaviAktivni}>Nastavi</button>
      {:else}
        <button type="button" class="sporedni-gumb" onclick={() => ucitaj()}>Osvježi</button>
      {/if}
    </div>
  {/if}

  {#if startPoruka}
    <p class="banner-info" role="status" data-testid="izazov-start-poruka">{startPoruka}</p>
  {/if}

  {#if ucitava && !odgovor}
    <p class="ucitavanje" role="status">Učitavanje izazova…</p>
  {:else if greska && !odgovor}
    <p class="greska" role="alert">{greska}</p>
    <button type="button" class="primarni-gumb" onclick={() => ucitaj()}>Pokušaj ponovno</button>
  {:else if odgovor}
    <section class="meta-blok" aria-label="Napredak izazova" data-testid="izazov-meta">
      <div class="meta-napredak">
        <p class="meta-napredak-naslov">Napredak</p>
        <p class="meta-napredak-broj" data-testid="izazov-ukupni-napredak">
          {ukupnoZavrseno} / {UKUPNO_IZAZOVA} izazova završeno
        </p>
        <div
          class="meta-traka"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={UKUPNO_IZAZOVA}
          aria-valuenow={ukupnoZavrseno}
          aria-label="Ukupni napredak izazova"
        >
          <span class="meta-traka-ispuna" style={`width: ${ukupnoPostotak}%`}></span>
        </div>
        {#if tekstDijeljenjaUkupnihIzazova}
          <div class="meta-dijeljenje">
            <GumbPodijeli
              tekst={tekstDijeljenjaUkupnihIzazova}
              vrsta="izazovi_ukupno"
              izvor="izazovi"
            />
          </div>
        {/if}
        <p class="meta-zvjezdice" data-testid="izazov-zvjezdice" aria-label={`Izazivač ${zvjezdiceIzazivaca} od 5 zvjezdica`}>
          {tekstZvjezdicaIzazivaca(zvjezdiceIzazivaca)}
        </p>
        {#if milestoneNagrade.length > 0}
          <ul class="milestone-lista" aria-label="Milestone nagrade izazova" data-testid="izazov-milestone">
            {#each milestoneNagrade as m (m.prag)}
              <li class:osvojeno={m.osvojeno}>{m.naziv}</li>
            {/each}
          </ul>
        {/if}
      </div>
    </section>

    <div class="izazov-dnevni-slot" data-testid="izazov-dnevni-slot">
      {#if dnevni && omogucen}
        <KarticaIzazovDana {dnevni} {jeGost} onIgraj={igrajDnevni} />
      {/if}
    </div>

    <section
      class="level-klizac"
      aria-roledescription="klizač"
      aria-label="Razine izazova"
      data-testid="izazov-level-tabovi"
    >
      <button
        type="button"
        class="level-strelica level-strelica--lijevo"
        aria-label="Prethodna razina"
        title={indeksKlizaca === 0 ? 'Nema prethodne razine' : 'Prethodna razina'}
        disabled={indeksKlizaca === 0}
        data-testid="izazov-level-lijevo"
        onclick={() => pomakniLevel(-1)}
      >
        <ChevronLeft size={22} aria-hidden="true" />
      </button>
      <div
        class="klizac"
        role="group"
        bind:this={klizac}
        {@attach poravnajNaSirinu}
        onscroll={naScrollKlizaca}
        onscrollend={naKrajScrollaKlizaca}
      >
        {#each leveli as L, i (L.level)}
          <article
            class="level-slajd"
            class:zakljucan={L.status === 'zakljucan'}
            data-testid={`izazov-level-${L.level}`}
            aria-hidden={i !== indeksKlizaca}
            inert={i !== indeksKlizaca}
            aria-current={i === indeksKlizaca ? 'true' : undefined}
          >
            <p class="tab-naziv">{L.naziv}</p>
            <p class="level-opis">{OPISI_PROTIVNIKA[L.level]}</p>
            {#if L.status === 'zakljucan'}
              <p class="tab-meta tab-zakljucano"><img class="ikona-lokot" src="/ikone/ui-zakljucano-zatvoreni-lokot.webp" alt="" width="28" height="28" /> Zaključano</p>
            {:else}
              <p class="tab-meta">{L.zavrseno} / {L.ukupno} riješenih izazova na ovoj razini</p>
              <div
                class="level-traka"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={L.ukupno}
                aria-valuenow={L.zavrseno}
                aria-valuetext={ariaTekstNapretkaLevela(L)}
                aria-label={ariaTekstNapretkaLevela(L)}
                data-testid={`izazov-level-progress-${L.level}`}
              >
                <span style={`width: ${postotakNapretka(L.zavrseno, L.ukupno)}%`}></span>
              </div>
            {/if}
          </article>
        {/each}
      </div>
      <button
        type="button"
        class="level-strelica level-strelica--desno"
        aria-label="Sljedeća razina"
        title={indeksKlizaca >= leveli.length - 1 ? 'Nema sljedeće razine' : 'Sljedeća razina'}
        disabled={leveli.length === 0 || indeksKlizaca >= leveli.length - 1}
        data-testid="izazov-level-desno"
        onclick={() => pomakniLevel(1)}
      >
        <ChevronRight size={22} aria-hidden="true" />
      </button>
    </section>

    {#if levelObavijest}
      <p class="banner-info" role="status" data-testid="izazov-level-obavijest">{levelObavijest}</p>
    {/if}

    {#if prikazZakljucan}
      <div class="level-zakljucan" role="status" data-testid="izazov-level-zakljucan">
        <img class="ikona-lokot ikona-lokot--velika" src="/ikone/ui-zakljucano-zatvoreni-lokot.webp" alt="" width="96" height="96" />
        <p>
          Prvo pređi sve izazove u {prethodnaRazina ? LOKATIV_RAZINE[prethodnaRazina] : 'prethodnoj razini'}.
        </p>
      </div>
    {:else}
      {#if tekstUnlocka}
        <p class="banner-info" role="status" data-testid="izazov-sljedeci-unlock">{tekstUnlocka}</p>
      {/if}
      <MapaIzazova
        sekcije={karticePoFormatu}
        zavrsenoUkupno={ukupnoZavrseno}
        startOnemogucen={startUTijeku || !omogucen}
        onOtvori={otvoriCvor}
      />
    {/if}
  {/if}

  <p class="povratak"><a href="/">← Povratak na naslovnu</a></p>
</main>

{#if pregledKartica}
  <PregledIzazova
    kartica={pregledKartica}
    startOnemogucen={startUTijeku || !omogucen}
    onZatvori={zatvoriPregled}
    onZapocni={zapocniIzPregleda}
  />
{/if}

<style>
  .izazovi-stranica {
    width: 100%;
    max-width: none;
    margin: 0 auto;
    padding: 16px 0 48px;
  }

  /* Header na desktopu nema unutarnji padding, a .stranica ima 16px. Izvuci sadržaj na istu širinu. */
  @media (min-width: 1000px) {
    .izazovi-stranica {
      width: calc(100% + 32px);
      margin-inline: -16px;
    }
  }

  .naslov h1 {
    margin: 0;
    line-height: var(--visina-reda-naslov);
  }

  .podnaslov {
    margin: 6px 0 0;
    color: var(--boja-tekst-sekundarni);
  }

  .meta-blok {
    margin: 18px 0 0;
    padding: 14px 16px;
    border: 1px solid var(--boja-obrub);
    border-radius: 12px;
    background: var(--boja-povrsina-2);
  }

  .meta-napredak-naslov {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .meta-napredak-broj {
    margin: 4px 0 0;
    color: var(--boja-tekst-osnovni);
    font-weight: 700;
    font-size: var(--tekst-baza);
  }

  .meta-traka {
    margin-top: 8px;
    height: 10px;
    border-radius: 999px;
    background: var(--boja-povrsina-3);
    overflow: hidden;
  }

  .meta-zvjezdice {
    margin: 8px 0 0;
    letter-spacing: 0.08em;
    font-size: 1.15rem;
  }

  .milestone-lista {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
  }

  .milestone-lista li {
    padding: 3px 8px;
    border: 1px solid var(--boja-obrub);
    border-radius: 999px;
    font-size: var(--tekst-sitni);
    color: var(--boja-tekst-sekundarni);
  }

  .milestone-lista li.osvojeno {
    color: var(--boja-tekst-osnovni);
    font-weight: 700;
    border-color: var(--boja-zlato-obrub, var(--boja-obrub-jaci));
  }

  .level-traka {
    align-self: center;
    width: min(100%, 420px);
    margin-top: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--boja-povrsina-3);
    overflow: hidden;
  }

  .level-traka span {
    display: block;
    height: 100%;
    background: var(--boja-zuta-krema);
  }

  .meta-traka-ispuna {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--boja-zuta-krema);
    min-width: 0;
    transition: width 0.25s ease;
  }

  .meta-dijeljenje {
    margin-top: 12px;
  }

  .banner-info,
  .banner-aktivni {
    margin: 14px 0 0;
    padding: 12px 14px;
    border-radius: 10px;
    background: var(--boja-povrsina-2);
    border: 1px solid var(--boja-obrub);
  }

  .banner-aktivni {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .banner-aktivni p {
    margin: 0;
  }

  .level-klizac {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    min-width: 0;
    margin: 16px 0 0;
    align-items: center;
  }

  .klizac {
    grid-column: 1 / -1;
    grid-row: 1;
  }

  .level-strelica--lijevo {
    grid-column: 1;
    grid-row: 2;
    justify-self: start;
  }

  .level-strelica--desno {
    grid-column: 2;
    grid-row: 2;
    justify-self: end;
  }

  @media (min-width: 1000px) {
    .level-klizac {
      grid-template-columns: auto minmax(0, 1fr) auto;
      gap: 12px;
    }

    .level-strelica--lijevo,
    .level-strelica--desno,
    .klizac {
      grid-row: 1;
    }

    .level-strelica--lijevo { grid-column: 1; }
    .klizac { grid-column: 2; }
    .level-strelica--desno { grid-column: 3; }
  }

  .level-strelica {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-osnovni);
    cursor: pointer;
  }

  .level-strelica:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .klizac {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 100%;
    width: 100%;
    overflow-x: hidden;
  }

  .level-slajd {
    position: relative;
    min-width: 0;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 100%;
    padding: 16px;
    overflow: visible;
    border: 1px solid var(--boja-obrub);
    border-radius: 12px;
    background: var(--boja-povrsina-2);
    text-align: center;
  }

  .level-slajd.zakljucan {
    opacity: 0.72;
  }

  .tab-naziv {
    display: inline-block;
    margin: 0;
    max-width: 100%;
    font-family: var(--font-naslov);
    font-size: var(--naslov-2);
    font-weight: 700;
    line-height: 1.15;
    text-align: center;
  }

  .level-opis {
    margin: 0;
    max-width: 36rem;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
    line-height: 1.4;
  }

  .level-zakljucan {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    width: 100%;
    min-height: 280px;
    margin-top: 24px;
    padding: 40px 16px;
    border: 1px solid var(--boja-obrub);
    border-radius: 12px;
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-sekundarni);
    text-align: center;
  }

  .level-zakljucan p {
    margin: 0;
    max-width: 28rem;
    color: var(--boja-tekst-osnovni);
    font-size: var(--tekst-baza);
    font-weight: 700;
    line-height: 1.4;
  }

  .tab-meta {
    margin: 0;
    font-weight: 600;
    font-size: var(--tekst-sitni);
    opacity: 0.85;
  }

  .ikona-lokot {
    display: block;
    width: 28px;
    height: 28px;
    object-fit: contain;
  }
  .ikona-lokot--velika {
    width: 96px;
    height: 96px;
  }
  .tab-zakljucano {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .ucitavanje,
  .greska {
    margin: 16px 0;
  }

  .greska {
    color: var(--boja-opasnost, #b00020);
  }

  .povratak {
    margin-top: 32px;
  }

  .povratak a {
    color: var(--boja-tekst-sekundarni);
  }

  .primarni-gumb,
  .sporedni-gumb {
    display: inline-flex;
    align-items: center;
    border-radius: var(--radijus-kontrola);
    padding: 10px 20px;
    font-weight: 700;
    border: none;
    cursor: pointer;
  }

  .primarni-gumb {
    background: var(--boja-pozadina-primarna);
    color: var(--boja-tekst-na-primarnoj, #fff);
  }

  .sporedni-gumb {
    background: transparent;
    border: 1px solid var(--boja-obrub);
    color: inherit;
  }
</style>
