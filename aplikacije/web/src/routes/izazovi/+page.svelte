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
    PRAG_DUGE_RIJECI_IZAZOVA,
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
  import PojamPomoc from '$lib/komponente/PojamPomoc.svelte';
  import GumbPodijeli from '$lib/komponente/GumbPodijeli.svelte';
  import { tekstDijeljenjaIzazovaUkupno } from '$lib/dijeljenje/indeks.js';

  const IKONA_FORMATA: Record<FormatIzazova, string> = {
    DV: '/ikone/izazovi-dvoboj-ljudski-igrac-i-jedan-bot.webp',
    TR: '/ikone/izazovi-troboj-ljudski-igrac-i-dva-bota.webp',
    CE: '/ikone/izazovi-cetveroboj-ljudski-igrac-i-tri-bota.webp',
  };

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

  type UvjetKartice = {
    kljuc: 'duge_rijeci' | 'bez_pogreske' | 'brzi_timer';
    naziv: string;
    opis: string;
    ikona: string;
  };

  const BULLET_UVJETA = '/ikone/lista-bullet-mint-tocka.webp';
  const IKONE_UVJETA: Record<UvjetKartice['kljuc'], string> = {
    brzi_timer: BULLET_UVJETA,
    duge_rijeci: BULLET_UVJETA,
    bez_pogreske: BULLET_UVJETA,
  };

  /** Opisi posebnih uvjeta na karticama. */
  const OPISI_UVJETA = {
    duge_rijeci: (broj: number) =>
      broj === 1
        ? `Moraš odigrati 1 riječ od najmanje ${PRAG_DUGE_RIJECI_IZAZOVA} slova.`
        : `Moraš odigrati ${broj} riječi od najmanje ${PRAG_DUGE_RIJECI_IZAZOVA} slova.`,
    bez_pogreske:
      'Ne smiješ pogriješiti nijednu riječ. Prva pogrešna riječ završava izazov — moraš pobijediti bez greške.',
    brzi_timer: (sek: number) =>
      `Na svom potezu imaš samo ${sek} sekundi za odgovor umjesto uobičajenih 30.`,
  } as const;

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
  const NAZIVI_REDOSLEDA: Record<1 | 2 | 3 | 4 | 5, string> = {
    1: 'Zagrijavanje',
    2: 'Skraćeno vrijeme',
    3: 'Duge riječi',
    4: 'Perfekcionizam',
    5: 'Sve odjednom',
  };
  let startUTijeku = $state(false);
  let startPoruka = $state<string | null>(null);
  let timeoutPotvrde: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;

  const aktivni = $derived(odgovor?.napredak.aktivniPokusaj ?? null);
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

  function statusAria(status: StavkaKatalogaIzazovaDto['status']): string {
    if (status === 'zavrsen') return 'završen';
    if (status === 'dostupan') return 'dostupan';
    return 'zaključan';
  }

  /** Posebni uvjeti kartice — duge riječi, bez pogreške, ne-ka, brzi timer. */
  function posebniUvjeti(kartica: StavkaKatalogaIzazovaDto): UvjetKartice[] {
    const uvjeti: UvjetKartice[] = [];
    const duge = kartica.ciljevi.dugeRijeci ?? 0;
    if (duge > 0) {
      uvjeti.push({
        kljuc: 'duge_rijeci',
        naziv: duge === 1
          ? `1× ≥${PRAG_DUGE_RIJECI_IZAZOVA} slova`
          : `${duge}× ≥${PRAG_DUGE_RIJECI_IZAZOVA} slova`,
        opis: OPISI_UVJETA.duge_rijeci(duge),
        ikona: IKONE_UVJETA.duge_rijeci,
      });
    }
    if (kartica.ciljevi.bezPogreske) {
      uvjeti.push({
        kljuc: 'bez_pogreske',
        naziv: 'Bez pogreške',
        opis: OPISI_UVJETA.bez_pogreske,
        ikona: IKONE_UVJETA.bez_pogreske,
      });
    }
    if (kartica.turnDurationMs < 30_000) {
      const sek = Math.round(kartica.turnDurationMs / 1000);
      uvjeti.push({
        kljuc: 'brzi_timer',
        naziv: `${sek} s`,
        opis: OPISI_UVJETA.brzi_timer(sek),
        ikona: IKONE_UVJETA.brzi_timer,
      });
    }
    return uvjeti;
  }

  function pokreniKarticu(kartica: StavkaKatalogaIzazovaDto) {
    if (startUTijeku || kartica.status === 'zakljucan') return;
    zapocni(kartica.id);
  }

  function zapocni(challengeId: IdIzazova) {
    if (startUTijeku) return;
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
    socket.emit('izazov:zapocni', { challengeId, requestId: noviRequestIdIzazova() }, potvrda);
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
    const zivaPrivatnaPartija = Boolean(
      privatna && igra.partijaId && !igra.kraj && igra.statusSpremanja === 'nije_zavrsena',
    );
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
      const zatrazeni = $page.url.searchParams.get('zapocni');
      if (zatrazeni && odgovor) {
        const stavka = odgovor.katalog.find((s) => s.id === zatrazeni);
        if (stavka) {
          if (levelJeOtkljucan(stavka.level, odgovor.napredak.leveli)) {
            odabraniLevel = stavka.level;
            uskladiKlizac(stavka.level, odgovor.napredak.leveli);
            sinkronizirajUrl(stavka.level, true);
          }
          pokreniKarticu(stavka);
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
      </div>
    </section>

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
    {#each karticePoFormatu as sekcija (sekcija.format)}
      <section
        class="format-sekcija"
        aria-labelledby={`format-${sekcija.format}`}
        data-testid={`izazov-format-${sekcija.format}`}
      >
        <div class="format-glava">
          <h3 id={`format-${sekcija.format}`}>
            <img
              class="format-ikona"
              src={IKONA_FORMATA[sekcija.format]}
              alt=""
              width="64"
              height="64"
            />
            {sekcija.naziv}
            <span class="format-meta">· {sekcija.zavrseno}/5</span>
          </h3>
          <div class="format-tocke" aria-hidden="true">
            {#each Array.from({ length: 5 }, (_, i) => i < sekcija.zavrseno) as gotovo, i (i)}
              <span class="format-tocka" class:gotovo></span>
            {/each}
          </div>
        </div>
        <div class="mreza">
          {#each sekcija.kartice as kartica (kartica.id)}
            {@const uvjeti = posebniUvjeti(kartica)}
            <article
              class="kartica"
              class:kartica--zavrsna={kartica.redoslijedUFormatu === 5}
              class:zakljucan={kartica.status === 'zakljucan'}
              class:zavrsen={kartica.status === 'zavrsen'}
              class:dostupan={kartica.status === 'dostupan'}
              data-testid={`izazov-kartica-${kartica.id}`}
              data-status={kartica.status}
            >
              {#if kartica.redoslijedUFormatu === 5 && kartica.status === 'zakljucan'}
                <div class="kartica-samo-lokot">
                  <img class="ikona-lokot" src="/ikone/ui-zakljucano-zatvoreni-lokot.webp" alt="" width="51" height="51" />
                  <p>Za otključavanje pobjedi sva 4 prethodna izazova.</p>
                </div>
              {:else}
              <div class="kartica-glava">
                <h4 class="kartica-broj">{NAZIVI_REDOSLEDA[kartica.redoslijedUFormatu]}</h4>
                {#if kartica.status === 'zavrsen'}
                  <span class="kvacica" aria-hidden="true" title="Završeno">✓</span>
                {:else if kartica.status === 'zakljucan'}
                  <span class="brava" aria-hidden="true" title="Zaključano">
                    <img class="ikona-lokot" src="/ikone/ui-zakljucano-zatvoreni-lokot.webp" alt="" width="26" height="26" />
                  </span>
                {/if}
              </div>
              <span class="kartica-uvjeti">
                {#if uvjeti.length === 0}
                  <p class="kartica-uvjet-prazno">Pobjedi, bez posebnih uvjeta.</p>
                {:else}
                  {#each uvjeti as uvjet (uvjet.kljuc)}
                    <span class="kartica-uvjet-red">
                      <img class="uvjet-ikona" src={uvjet.ikona} alt="" width="22" height="22" />
                      <PojamPomoc
                        tekst={uvjet.naziv}
                        opis={uvjet.opis}
                        id={`izazov-uvjet-${kartica.id}-${uvjet.kljuc}`}
                        ariaLabel={`Što znači ${uvjet.naziv}?`}
                        pozicioniranje="uz-okidac"
                        hoverNaUredaju={true}
                      />
                    </span>
                  {/each}
                {/if}
              </span>
              {#if kartica.status === 'zakljucan'}
                <span class="zakljucano-oznaka">Zaključano</span>
              {:else}
                <button
                  type="button"
                  class="igraj-red"
                  data-testid={`izazov-igraj-${kartica.id}`}
                  disabled={startUTijeku || !omogucen}
                  aria-label={`${kartica.status === 'zavrsen' ? 'Ponovi izazov' : 'Prihvati izazov'}, ${NAZIVI_REDOSLEDA[kartica.redoslijedUFormatu]}`}
                  onclick={() => pokreniKarticu(kartica)}
                >
                  <span class="igraj-natpis">
                    {kartica.status === 'zavrsen' ? 'Ponovi izazov' : 'Prihvati izazov'}
                  </span>
                  <img class="igraj" src="/ikone/ui-pokreni-igru-trokut-u-mint-krugu.webp" alt="" width="67" height="67" />
                </button>
              {/if}
              {/if}
            </article>
          {/each}
        </div>
      </section>
    {/each}
    {/if}
  {/if}

  <p class="povratak"><a href="/">← Povratak na naslovnu</a></p>
</main>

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

  .format-sekcija {
    margin-top: 24px;
  }

  .format-glava {
    margin: 0 0 12px;
  }

  .format-sekcija h3 {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .format-ikona {
    width: 64px;
    height: 64px;
    flex: 0 0 auto;
    object-fit: contain;
  }

  @media (max-width: 719px) {
    .format-sekcija h3 {
      font-size: 26px;
    }

    .format-meta {
      font-size: 18px;
    }

    .format-ikona {
      width: 88px;
      height: 88px;
    }
  }

  .format-meta {
    font-weight: 600;
    font-size: var(--tekst-mali);
    color: var(--boja-tekst-sekundarni);
  }

  .format-tocke {
    display: flex;
    gap: 6px;
    margin-top: 8px;
  }

  .format-tocka {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 1.5px solid var(--boja-obrub-jaci);
    background: transparent;
  }

  .format-tocka.gotovo {
    background: var(--boja-zuta-krema);
    border-color: var(--boja-zuta-krema);
  }

  .mreza {
    display: grid;
    grid-template-columns: 1fr;
    grid-auto-rows: 1fr;
    align-items: stretch;
    gap: 10px;
  }

  @media (min-width: 720px) {
    .mreza {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .kartica--zavrsna {
      grid-column: span 2;
    }
  }

  @media (max-width: 719px) {
    .mreza {
      grid-auto-rows: auto;
    }

    .kartica:not(.kartica--zavrsna) {
      height: auto;
      min-height: 0;
      padding-bottom: 76px;
    }

    .kartica:not(.kartica--zavrsna).zakljucan {
      padding-bottom: 14px;
    }

    .kartica:not(.kartica--zavrsna) .kartica-uvjeti {
      position: static;
      inset: auto;
      align-items: flex-start;
      justify-content: flex-start;
      text-align: left;
      width: 100%;
      gap: 6px;
      padding: 2px 0 0;
    }

    .kartica--zavrsna.zakljucan {
      height: auto;
      min-height: 0;
    }

    .kartica--zavrsna.zakljucan .kartica-samo-lokot {
      flex: 0 0 auto;
      align-items: flex-start;
      text-align: left;
      padding: 10px 0 6px;
    }

    .kartica--zavrsna:not(.zakljucan) {
      height: auto;
      min-height: 0;
      padding-bottom: 84px;
    }

    .kartica--zavrsna:not(.zakljucan) .kartica-uvjeti {
      position: static;
      inset: auto;
      align-items: flex-start;
      justify-content: flex-start;
      text-align: left;
      width: 100%;
      flex: 0 0 auto;
      padding: 12px 0 4px;
    }
  }

  .kartica {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    height: 100%;
    min-height: 248px;
    padding: 14px;
    text-align: left;
    border: 1px solid var(--boja-obrub);
    border-radius: 12px;
    background: var(--boja-povrsina);
    color: inherit;
    cursor: default;
    overflow: visible;
    transition: border-color 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
  }

  .kartica:hover,
  .kartica:focus-visible {
    border-color: var(--boja-obrub);
    outline: none;
  }
  .igraj-red {
    position: absolute;
    right: 10px;
    bottom: 4px;
    z-index: 2;
    display: flex;
    align-items: center;
    gap: 2px;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    font: inherit;
  }
  .igraj-natpis {
    font-size: var(--tekst-mali);
    font-weight: 700;
    color: var(--boja-tekst-sekundarni);
    line-height: 1.3;
  }
  .igraj {
    display: block;
    width: 67.2px;
    height: 67.2px;
  }
  .igraj-red:disabled { opacity: 0.6; cursor: default; }
  .ikona-lokot {
    display: block;
    width: 28px;
    height: 28px;
    object-fit: contain;
  }
  .brava .ikona-lokot {
    width: 25.6px;
    height: 25.6px;
  }
  .ikona-lokot--velika {
    width: 96px;
    height: 96px;
  }
  .zakljucano-oznaka {
    margin-top: auto;
    color: var(--boja-tekst-sekundarni);
    font-weight: 700;
  }
  .kartica-samo-lokot {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    width: 100%;
    text-align: center;
  }
  .kartica-samo-lokot .ikona-lokot {
    width: 51.2px;
    height: 51.2px;
  }
  .kartica-samo-lokot p {
    margin: 0;
    max-width: 16rem;
    color: var(--boja-tekst-osnovni);
    font-size: var(--tekst-mali);
    font-weight: 700;
    line-height: 1.4;
  }
  .tab-zakljucano {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .kartica.zakljucan {
    opacity: 0.68;
    background: var(--boja-povrsina-3);
  }

  .kartica.zavrsen {
    border-color: var(--boja-zlato-obrub);
    box-shadow: inset 0 0 0 1px var(--boja-zlato-obrub);
  }

  .kartica.dostupan {
    box-shadow: inset 0 0 0 1px rgb(248 221 154 / 35%);
  }

  .kartica-glava {
    position: relative;
    z-index: 1;
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .kartica-broj {
    margin: 0;
    min-width: 0;
    font-family: var(--font-naslov);
    font-size: var(--tekst-baza);
    line-height: var(--visina-reda-naslov);
    font-weight: 700;
    color: var(--boja-tekst-naslov);
  }

  .kvacica {
    color: var(--boja-zlato-tekst);
    font-weight: 800;
  }

  .brava {
    color: var(--boja-tekst-sekundarni);
    display: inline-flex;
  }

  .kartica-uvjeti {
    position: absolute;
    inset: 14px 14px 76px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    gap: 8px;
    width: auto;
    min-width: 0;
    font-size: var(--tekst-mali);
    color: var(--boja-tekst-sekundarni);
    line-height: 1.3;
    overflow: visible;
    text-align: left;
  }

  .kartica-uvjet-prazno {
    margin: 0;
    font-size: var(--tekst-mali);
    font-weight: 700;
    color: var(--boja-tekst-sekundarni);
  }

  .kartica-uvjet-red {
    display: inline-flex;
    flex-direction: row;
    align-items: center;
    justify-content: flex-start;
    gap: 8px;
    min-width: 0;
  }

  @media (min-width: 720px) {
    .kartica--zavrsna .kartica-uvjeti {
      flex-direction: row;
      align-items: center;
      justify-content: flex-start;
      gap: 28px;
    }

    .kartica--zavrsna .kartica-uvjet-red {
      flex: 0 1 auto;
      max-width: none;
    }
  }

  .uvjet-ikona {
    width: 22px;
    height: 22px;
    flex: 0 0 22px;
    object-fit: contain;
  }

  .kartica-uvjeti :global(.pojam-gumb) {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
    font-weight: 700;
    min-width: 0;
    min-height: 0;
  }

  .kartica-uvjeti :global(.pojasnjenje) {
    z-index: 40;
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
