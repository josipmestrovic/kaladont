<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { afterNavigate, goto } from '$app/navigation';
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
  import { pokreniJednokratniUlaz } from '$lib/animacije/jednokratni-ulaz.js';
  import { dohvatiSocket } from '$lib/socket.js';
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
    tekstRazlogaZakljucavanja,
    zadaniLevelIzazova,
  } from '$lib/izazovi-klijent.js';
  import PojamPomoc from '$lib/komponente/PojamPomoc.svelte';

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
    kljuc: 'duge_rijeci' | 'bez_pogreske' | 'bez_ka' | 'brzi_timer';
    naziv: string;
    opis: string;
  };

  /** Opisi posebnih uvjeta na karticama. */
  const OPISI_UVJETA = {
    duge_rijeci: (broj: number) =>
      broj === 1
        ? `Moraš odigrati 1 riječ od najmanje ${PRAG_DUGE_RIJECI_IZAZOVA} slova.`
        : `Moraš odigrati ${broj} riječi od najmanje ${PRAG_DUGE_RIJECI_IZAZOVA} slova.`,
    bez_pogreske:
      'Ne smiješ pogriješiti nijednu riječ. Prva pogrešna riječ završava izazov — moraš pobijediti bez greške.',
    bez_ka:
      'Ne smiješ završiti riječ na ka. Ako odigraš riječ koja završava na ka, izazov odmah završava.',
    brzi_timer: (sek: number) =>
      `Na svom potezu imaš samo ${sek} sekundi za odgovor umjesto uobičajenih 30.`,
  } as const;

  const igra = dohvatiStanjeIgre();

  let odgovor = $state<OdgovorKatalogaIzazova | null>(null);
  let ucitava = $state(true);
  let greska = $state<string | null>(null);
  let odabraniLevel = $state<LevelIzazova>(1);
  let levelObavijest = $state<string | null>(null);
  let startUTijeku = $state(false);
  let startPoruka = $state<string | null>(null);
  let zakljucanPopup = $state<string | null>(null);
  let timeoutPotvrde: ReturnType<typeof setTimeout> | null = null;
  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let naslovEl: HTMLElement | undefined = $state();
  let metaEl: HTMLElement | undefined = $state();
  let levelTaboviEl: HTMLElement | undefined = $state();
  let katalogSadrzajEl: HTMLElement | undefined = $state();
  let zakljucanDijalogEl: HTMLElement | undefined = $state();
  let ocistiUlaze: Array<() => void> = [];
  let naslovUlazPotrosen = false;
  let katalogUlazPotrosen = false;

  const aktivni = $derived(odgovor?.napredak.aktivniPokusaj ?? null);
  const omogucen = $derived(odgovor?.omogucen === true);
  const leveli = $derived(odgovor?.napredak.leveli ?? []);
  const aktivniAgregat = $derived(leveli.find((L) => L.level === odabraniLevel) ?? null);
  const ukupnoZavrseno = $derived(odgovor?.napredak.zavrseniChallengeIds.length ?? 0);
  const ukupnoPostotak = $derived(Math.round((ukupnoZavrseno / UKUPNO_IZAZOVA) * 100));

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
        .filter((s) => s.level === odabraniLevel && s.format === format)
        .sort((a, b) => a.redoslijedUFormatu - b.redoslijedUFormatu);
      return {
        format,
        naziv: agregat?.naziv ?? NAZIVI_FORMATA_IZAZOVA[format],
        zavrseno: agregat?.zavrseno ?? 0,
        kartice,
      };
    });
  })());

  function ocistiSveUlaze() {
    for (const ocisti of ocistiUlaze) ocisti();
    ocistiUlaze = [];
  }

  async function pokreniUlazNaslova() {
    if (naslovUlazPotrosen || !naslovEl) return;
    naslovUlazPotrosen = true;
    await tick();
    if (!naslovEl) return;
    ocistiUlaze.push(
      pokreniJednokratniUlaz(naslovEl, {
        klasa: 'animacija-ulaz',
        imeAnimacije: 'animacija-ulaz-kf',
      }),
    );
  }

  async function pokreniUlazKataloga() {
    await tick();
    if (metaEl) {
      ocistiUlaze.push(
        pokreniJednokratniUlaz(metaEl, {
          klasa: 'animacija-fade',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    }
    if (levelTaboviEl) {
      levelTaboviEl.style.setProperty('--anim-indeks', '1');
      ocistiUlaze.push(
        pokreniJednokratniUlaz(levelTaboviEl, {
          klasa: 'animacija-fade-stagger',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    }
    const kartice = katalogSadrzajEl?.querySelectorAll<HTMLElement>('.kartica');
    kartice?.forEach((kartica, indeks) => {
      if (indeks >= 5) return;
      kartica.style.setProperty('--anim-indeks', String(indeks));
      ocistiUlaze.push(
        pokreniJednokratniUlaz(kartica, {
          klasa: 'animacija-fade-stagger',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    });
  }

  async function pokreniUlazLevelSadrzaja() {
    await tick();
    if (!katalogSadrzajEl) return;
    ocistiUlaze.push(
      pokreniJednokratniUlaz(katalogSadrzajEl, {
        klasa: 'animacija-fade',
        imeAnimacije: 'animacija-fade-kf',
      }),
    );
  }

  async function pokreniUlazZakljucanog() {
    await tick();
    if (!zakljucanDijalogEl) return;
    ocistiUlaze.push(
      pokreniJednokratniUlaz(zakljucanDijalogEl, {
        klasa: 'animacija-slide',
        imeAnimacije: 'animacija-slide-kf',
      }),
    );
  }

  async function ucitaj() {
    ucitava = true;
    greska = null;
    try {
      odgovor = await dohvatiKatalogIzazova();
      primijeniLevelIzUrl(odgovor.napredak.leveli);
      if (!katalogUlazPotrosen) {
        katalogUlazPotrosen = true;
        const autoStart = $page.url.searchParams.get('zapocni');
        const imaResume = Boolean(odgovor.napredak.aktivniPokusaj?.partijaId);
        if (!autoStart && !imaResume) {
          void pokreniUlazKataloga();
        }
      }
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
      sinkronizirajUrl(zatrazeni, false);
      return;
    }
    if (zatrazeni && !levelJeOtkljucan(zatrazeni, lista)) {
      odabraniLevel = zadani;
      levelObavijest = `Level ${zatrazeni} još nije otključan — prikazujem ${NAZIVI_LEVELA_IZAZOVA[zadani]}.`;
      sinkronizirajUrl(zadani, true);
      return;
    }
    odabraniLevel = zadani;
    levelObavijest = null;
    sinkronizirajUrl(zadani, true);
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
    const promijenjen = odabraniLevel !== level;
    odabraniLevel = level;
    levelObavijest = null;
    sinkronizirajUrl(level, false);
    if (promijenjen) void pokreniUlazLevelSadrzaja();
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
      });
    }
    if (kartica.ciljevi.bezPogreske) {
      uvjeti.push({
        kljuc: 'bez_pogreske',
        naziv: 'Bez pogreške',
        opis: OPISI_UVJETA.bez_pogreske,
      });
    }
    if (kartica.ciljevi.bezZavrsavanjaNaKa) {
      uvjeti.push({
        kljuc: 'bez_ka',
        naziv: 'Ne završi na ka',
        opis: OPISI_UVJETA.bez_ka,
      });
    }
    if (kartica.turnDurationMs < 30_000) {
      const sek = Math.round(kartica.turnDurationMs / 1000);
      uvjeti.push({
        kljuc: 'brzi_timer',
        naziv: `${sek} s`,
        opis: OPISI_UVJETA.brzi_timer(sek),
      });
    }
    return uvjeti;
  }

  function klikNaKarticu(kartica: StavkaKatalogaIzazovaDto) {
    if (startUTijeku) return;
    if (kartica.status === 'zakljucan') {
      zakljucanPopup = tekstRazlogaZakljucavanja(kartica.razlogZakljucavanja);
      void pokreniUlazZakljucanog();
      return;
    }
    zapocni(kartica.id);
  }

  function zatvoriZakljucanPopup() {
    zakljucanPopup = null;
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

  function tipkaNaKartici(dogadaj: KeyboardEvent, kartica: StavkaKatalogaIzazovaDto) {
    if (dogadaj.key !== 'Enter' && dogadaj.key !== ' ') return;
    // Tooltip gumbi unutar kartice imaju vlastiti Enter — ne pokreći izazov.
    if (dogadaj.target !== dogadaj.currentTarget) return;
    dogadaj.preventDefault();
    klikNaKarticu(kartica);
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

  afterNavigate(({ from, to }) => {
    if (!from || !to || to.url.pathname !== '/izazovi') return;
    void pokreniUlazNaslova();
  });

  onMount(() => {
    preloadKodaRutePartije();
    zagrijGameplayZvukove();
    pokreniSlusateljeIgre();
    aktivirajAudio();
    void ucitaj().then(() => {
      const zatrazeni = $page.url.searchParams.get('zapocni');
      if (zatrazeni && odgovor) {
        const stavka = odgovor.katalog.find((s) => s.id === zatrazeni);
        if (stavka) {
          if (levelJeOtkljucan(stavka.level, odgovor.napredak.leveli)) {
            odabraniLevel = stavka.level;
            sinkronizirajUrl(stavka.level, true);
          }
          klikNaKarticu(stavka);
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
    ocistiSveUlaze();
    if (timeoutPotvrde) clearTimeout(timeoutPotvrde);
    timeoutPotvrde = null;
    if (pollTimer) clearInterval(pollTimer);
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
  <header class="naslov" bind:this={naslovEl}>
    <h1 class="page-title">Izazovi</h1>
    <p class="podnaslov">Pobijedi izazove i otključaj nove razine. Pobjeda protiv botova donosi XP (Početnik 20/30/40 · Iskusni 50/75/100 · Majstor 100/150/200 · Velemajstor 200/300/400 za 1/2/3 bota), neovisno o posebnom uvjetu.</p>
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
        <button type="button" class="primarni-gumb animacija-pritisak" onclick={nastaviAktivni}>Nastavi</button>
      {:else}
        <button type="button" class="sporedni-gumb animacija-pritisak" onclick={() => ucitaj()}>Osvježi</button>
      {/if}
    </div>
  {/if}

  {#if startPoruka}
    <p class="banner-info" role="status" data-testid="izazov-start-poruka">{startPoruka}</p>
  {/if}

  {#if zakljucanPopup}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="zakljucan-podloga"
      role="presentation"
      data-testid="izazov-zakljucan-popup"
      onclick={zatvoriZakljucanPopup}
      onkeydown={(e) => e.key === 'Escape' && zatvoriZakljucanPopup()}
    >
      <div
        class="zakljucan-dijalog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="izazov-zakljucan-naslov"
        tabindex="-1"
        bind:this={zakljucanDijalogEl}
        onclick={(e) => e.stopPropagation()}
      >
        <h2 id="izazov-zakljucan-naslov">Zaključano</h2>
        <p>{zakljucanPopup}</p>
        <button type="button" class="primarni-gumb animacija-pritisak" onclick={zatvoriZakljucanPopup}>U redu</button>
      </div>
    </div>
  {/if}

  {#if ucitava && !odgovor}
    <p class="ucitavanje" role="status">Učitavanje izazova…</p>
  {:else if greska && !odgovor}
    <p class="greska" role="alert">{greska}</p>
    <button type="button" class="primarni-gumb animacija-pritisak" onclick={() => ucitaj()}>Pokušaj ponovno</button>
  {:else if odgovor}
    <section class="meta-blok" aria-label="Napredak izazova" data-testid="izazov-meta" bind:this={metaEl}>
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
      </div>
    </section>

    <nav class="pogled-tabovi" aria-label="Leveli izazova" data-testid="izazov-level-tabovi" bind:this={levelTaboviEl}>
      {#each leveli as L (L.level)}
        <button
          type="button"
          class:aktivan={L.level === odabraniLevel}
          class:zakljucan={L.status === 'zakljucan'}
          class:animacija-pritisak={L.status !== 'zakljucan'}
          data-testid={`izazov-level-${L.level}`}
          aria-pressed={L.level === odabraniLevel}
          disabled={L.status === 'zakljucan'}
          onclick={() => odaberiLevel(L.level)}
        >
          <span class="tab-naziv">{L.naziv}</span>
          <span class="tab-meta">{L.zavrseno}/{L.ukupno}</span>
        </button>
      {/each}
    </nav>

    {#if levelObavijest}
      <p class="banner-info" role="status" data-testid="izazov-level-obavijest">{levelObavijest}</p>
    {/if}

    <div class="katalog-sadrzaj" bind:this={katalogSadrzajEl}>
    {#each karticePoFormatu as sekcija (sekcija.format)}
      <section
        class="format-sekcija"
        aria-labelledby={`format-${sekcija.format}`}
        data-testid={`izazov-format-${sekcija.format}`}
      >
        <div class="format-glava">
          <h2 id={`format-${sekcija.format}`}>
            {sekcija.naziv}
            <span class="format-meta">· {sekcija.zavrseno}/5</span>
          </h2>
          <div class="format-tocke" aria-hidden="true">
            {#each Array.from({ length: 5 }, (_, i) => i < sekcija.zavrseno) as gotovo}
              <span class="format-tocka" class:gotovo></span>
            {/each}
          </div>
        </div>
        <div class="mreza">
          {#each sekcija.kartice as kartica (kartica.id)}
            {@const uvjeti = posebniUvjeti(kartica)}
            <div
              class="kartica"
              class:zakljucan={kartica.status === 'zakljucan'}
              class:zavrsen={kartica.status === 'zavrsen'}
              class:dostupan={kartica.status === 'dostupan'}
              role="button"
              tabindex="0"
              data-testid={`izazov-kartica-${kartica.id}`}
              data-status={kartica.status}
              aria-label={`Izazov ${kartica.redoslijedUFormatu}, ${statusAria(kartica.status)}`}
              onclick={() => klikNaKarticu(kartica)}
              onkeydown={(e) => tipkaNaKartici(e, kartica)}
            >
              <span class="kartica-glava">
                <strong class="kartica-broj">{kartica.redoslijedUFormatu}</strong>
                {#if kartica.status === 'zavrsen'}
                  <span class="kvacica" aria-hidden="true" title="Završeno">✓</span>
                {:else if kartica.status === 'zakljucan'}
                  <span class="brava" aria-hidden="true" title="Zaključan">
                    <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
                      <path
                        d="M8 1a3 3 0 0 0-3 3v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1V4a3 3 0 0 0-3-3Zm1.5 5h-3V4a1.5 1.5 0 1 1 3 0v2Z"
                      />
                    </svg>
                  </span>
                {:else}
                  <span class="kartica-strelica" aria-hidden="true" title="Dostupan">›</span>
                {/if}
              </span>
              <span class="kartica-uvjeti">
                <span class="kartica-uvjeti-oznaka">Posebni uvjet:</span>
                {#if uvjeti.length === 0}
                  <span class="kartica-uvjet-nema">nema</span>
                {:else}
                  <span class="kartica-uvjeti-lista">
                    {#each uvjeti as uvjet, i (uvjet.kljuc)}
                      {#if i > 0}
                        <span class="kartica-uvjet-razdjelnik" aria-hidden="true">|</span>
                      {/if}
                      <PojamPomoc
                        tekst={uvjet.naziv}
                        opis={uvjet.opis}
                        id={`izazov-uvjet-${kartica.id}-${uvjet.kljuc}`}
                        ariaLabel={`Što znači ${uvjet.naziv}?`}
                        pozicioniranje="uz-okidac"
                      />
                    {/each}
                  </span>
                {/if}
              </span>
            </div>
          {/each}
        </div>
      </section>
    {/each}
    </div>
  {/if}

  <p class="povratak"><a href="/" class="animacija-pritisak">← Povratak na naslovnu</a></p>
</main>

<style>
  .izazovi-stranica {
    max-width: 960px;
    margin: 0 auto;
    padding: 16px 16px 48px;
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
    transition: width var(--anim-trajanje-standard) ease;
  }

  @media (prefers-reduced-motion: reduce) {
    .meta-traka-ispuna {
      transition: none;
    }
  }

  :global(html[data-animacije-sucelja='iskljucene']) .meta-traka-ispuna {
    transition: none;
  }

  .banner-info,
  .banner-aktivni {
    margin: 14px 0 0;
    padding: 12px 14px;
    border-radius: 10px;
    background: var(--boja-povrsina-2);
    border: 1px solid var(--boja-obrub);
  }

  .zakljucan-podloga {
    position: fixed;
    z-index: 160;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 16px;
    background: var(--boja-zastor);
    backdrop-filter: blur(6px);
  }

  .zakljucan-dijalog {
    width: min(100%, 360px);
    padding: 22px 20px 18px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: 12px;
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-modal);
    text-align: center;
    display: grid;
    gap: 12px;
  }

  .zakljucan-dijalog h2 {
    margin: 0;
    font-size: var(--naslov-3);
  }

  .zakljucan-dijalog p {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
    line-height: 1.4;
  }

  .zakljucan-dijalog .primarni-gumb {
    justify-self: center;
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

  .pogled-tabovi {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    margin: 16px 0 0;
  }

  @media (min-width: 640px) {
    .pogled-tabovi {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  .pogled-tabovi button {
    min-width: 0;
    padding: 10px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: 10px;
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-size: var(--tekst-sitni);
    font-weight: 700;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
  }

  .pogled-tabovi button.aktivan {
    border-color: var(--boja-cta-pozadina);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
  }

  .pogled-tabovi button.zakljucan,
  .pogled-tabovi button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .tab-meta {
    font-weight: 600;
    opacity: 0.85;
  }

  .format-sekcija {
    margin-top: 24px;
  }

  .format-glava {
    margin: 0 0 12px;
  }

  .format-sekcija h2 {
    margin: 0;
    font-size: 1.25rem;
    font-weight: 800;
    color: var(--boja-tekst-osnovni);
    display: flex;
    align-items: baseline;
    gap: 6px;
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
    gap: 10px;
  }

  @media (min-width: 720px) {
    .mreza {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  .kartica {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    min-height: 104px;
    padding: 14px;
    text-align: left;
    border: 1px solid var(--boja-obrub);
    border-radius: 12px;
    background: var(--boja-povrsina);
    color: inherit;
    cursor: pointer;
    overflow: visible;
    transition: border-color 0.15s ease, box-shadow 0.15s ease, opacity 0.15s ease;
  }

  .kartica:hover:not(:disabled),
  .kartica:focus-visible:not(:disabled) {
    border-color: var(--boja-isticanje-tekst);
    outline: none;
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
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .kartica-broj {
    font-size: 1.35rem;
    line-height: 1.1;
    font-weight: 800;
  }

  .kvacica {
    color: var(--boja-zlato-tekst);
    font-weight: 800;
  }

  .brava {
    color: var(--boja-tekst-sekundarni);
    display: inline-flex;
  }

  .kartica-strelica {
    color: var(--boja-tekst-sekundarni);
    font-size: 1.25rem;
    line-height: 1;
    font-weight: 700;
  }

  .kartica-uvjeti {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 6px;
    font-size: var(--tekst-mali);
    color: var(--boja-tekst-sekundarni);
    line-height: 1.45;
    overflow: visible;
  }

  .kartica-uvjeti-oznaka {
    font-weight: 700;
  }

  .kartica-uvjet-nema {
    font-weight: 600;
  }

  .kartica-uvjeti-lista {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
  }

  .kartica-uvjet-razdjelnik {
    color: var(--boja-tekst-sekundarni);
    opacity: 0.7;
    font-weight: 600;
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
