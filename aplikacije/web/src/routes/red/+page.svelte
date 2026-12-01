<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { beforeNavigate, goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { dohvatiSocket } from '$lib/socket.js';
  import Zanimljivosti from '$lib/komponente/Zanimljivosti.svelte';
  import { dohvatiStanjeIgre, pokreniSlusateljeIgre } from '$lib/stanje-igre.svelte.js';
  import {
    igracAktivanZaNajavu,
    trebaPrikazatiNajavuPrvogIgraca,
    tekstNajavePrvogIgraca,
  } from '$lib/najava-prvog-igraca.js';
  import {
    aktivirajAudio,
    otkaziZvukoveOdbrojavanja,
    pustiAudio,
    zagrijGameplayZvukove,
    zakaziZvukoveOdbrojavanja,
    zaustaviSveZvukove,
  } from '$lib/audio-manager.js';
  import {
    dijagnostikaAktivna,
    postaviKontekstAudioOdbrojavanja,
    zabiljeziKlijentskoOdbrojavanje,
  } from '$lib/dijagnostika-odbrojavanja.js';
  import { deltaDoIsoSesije, dohvatiPomakSataMs } from '$lib/klijentski-sat.js';
  import {
    idiNaPartiju,
    otkaziAktivnuNavigacijuPartije,
    preloadKodaRutePartije,
  } from '$lib/navigacija-partija.js';
  import {
    imaAktivniPokusajReda,
    ocistiAktivniPokusajReda,
    oznaciAktivniPokusajReda,
    potrosiNamjeruUlaskaURed,
    smijeUcitiURed,
  } from '$lib/namjera-ulaska-u-red.js';
  import { potrosiBlokaduProlaznePovijesti } from '$lib/blokada-prolazne-povijesti.js';
  import {
    izracunajPrijelazniTick,
    kljucOdbrojavanjeTicka,
    novoSidroOdbrojavanja,
    smijePustitiOdbrojavanjeTick,
  } from '$lib/odbrojavanje-prikaz.js';
  import Avatar from '$lib/komponente/Avatar.svelte';
  import RedCekanjaKostur from '$lib/komponente/RedCekanjaKostur.svelte';
  import { putanjaBotAvatara } from '$lib/bot-avatari.js';
  import NadimakBota from '$lib/komponente/NadimakBota.svelte';
  import type { ModPartije, PayloadGreska, PocetakPartije, PravilnikPartije, RundaOtvorena, StanjePartije, StanjeReda } from 'zajednicko';
  import { BRZA_IGRA, formatirajNadimakBota, javnaSjedalaZaMod, ODGODA_POCETKA_PARTIJE_MS } from 'zajednicko';
  import { putanjaBrzeIgre } from '$lib/igraj-rute.js';

  let { data } = $props();
  const igra = dohvatiStanjeIgre();

  /** Javni lobby je uvijek Brza igra (kanonski URL dolazi iz +page.ts). */
  const trazeneMod = $derived(BRZA_IGRA.mod satisfies ModPartije);
  const trazenaPravila = $derived(BRZA_IGRA.pravila satisfies PravilnikPartije);
  const ukupnoMjesta = $derived(javnaSjedalaZaMod(trazeneMod));

  let stanje = $state<StanjeReda>({
    mojIgracId: '',
    mod: BRZA_IGRA.mod,
    mjesta: [null, null, null],
    prosjekCekanjaSek: 0,
  });
  let poruka = $state<string | null>(null);
  let obavijestLegacy = $state<string | null>(null);
  let countdown = $state<number | null>(null);
  /** Odvojeno od countdowna: uspješan prijelaz ne smije vratiti „Čekamo još…”. */
  let prijelazNaPartiju = $state(false);
  /** Dodijeljena partija dok goto traje ili nakon neuspjelog goto. */
  let dodijeljenaPartijaId = $state<string | null>(null);
  let greskaPrijelaza = $state<string | null>(null);
  let stanjeUcitano = $state(false);
  let odbrojavanjePartije: ReturnType<typeof setInterval> | null = null;
  let cekanjeStanjaTimeout: ReturnType<typeof setTimeout> | null = null;
  let ulazakPoslan = false;
  /** true pri goto na /partija — onDestroy ne smije ugasiti SFX početka partije. */
  let napustaRadiPartije = false;
  /** #208: generacija montaže — kasni ACK/timeout/retry/navigate nakon unmounta su no-op. */
  let generacijaMontaze = 0;
  let dopustenUlazakURed = false;
  let brojPokusajaUlaska = 0;
  let prethodniIgraci: Set<string> | null = null;
  const brojIgraca = $derived(stanje.mjesta.filter((mjesto) => mjesto !== null).length);
  const preostaloIgraca = $derived(Math.max(0, ukupnoMjesta - brojIgraca));
  const stanjeUskladjeno = $derived(stanje.mod === trazeneMod);
  const naslovLobbyja = 'Brza igra · Klasična pravila';
  const objasnjenjeLobbyja = 'Igra utječe na rang i mjesto na ljestvici.';
  /** #188: ista najava kao na /partija — flag + serverski sljedeciNaPotezuId. */
  const tekstNajavePrvog = $derived.by(() => {
    // Zadrži najavu i tijekom prijelaza (zamrznuti zadnji countdown prikaz).
    if (countdown === null) return null;
    const igracId = igra.sljedeciNaPotezuId;
    if (!igracId) return null;
    if (!igracAktivanZaNajavu(igracId, igra.eliminacije.map((e) => e.igracId))) return null;
    const brojAktivnih = igra.sjedala.filter(
      (s) => !igra.eliminacije.some((e) => e.igracId === s.igracId),
    ).length;
    if (
      !trebaPrikazatiNajavuPrvogIgraca({
        okruzenje: String($page.data.okruzenje ?? 'production'),
        brojAktivnih: brojAktivnih > 0 ? brojAktivnih : brojIgraca,
        zavrsena: Boolean(igra.kraj),
      })
    ) {
      return null;
    }
    const sjedalo = igra.sjedala.find((s) => s.igracId === igracId);
    const nadimak = sjedalo
      ? (sjedalo.jeBot ? formatirajNadimakBota(sjedalo.nadimak) : sjedalo.nadimak)
      : igracId;
    return tekstNajavePrvogIgraca({
      igracId,
      mojIgracId: igra.mojIgracId,
      nadimak,
    });
  });

  function najavaPocetkaZastarjela(pocetakIso: string): boolean {
    const delta = deltaDoIsoSesije(pocetakIso, performance.now());
    return delta == null || delta < -3000;
  }

  function pokreniPrijelazNaPartiju(
    partijaId: string,
    izvor: string,
    deadlineIso?: string,
  ) {
    dodijeljenaPartijaId = partijaId;
    stanjeUcitano = true;
    greskaPrijelaza = null;
    prijelazNaPartiju = true;
    napustaRadiPartije = true;
    // Zaustavi matchmaking retry nakon dodjele partije.
    if (cekanjeStanjaTimeout) {
      clearTimeout(cekanjeStanjaTimeout);
      cekanjeStanjaTimeout = null;
    }
    ocistiAktivniPokusajReda();
    idiNaPartiju(partijaId, {
      izvor,
      replaceState: true,
      ...(deadlineIso ? { deadlineIso } : {}),
      onGreska: () => {
        // Odustani već gasi dopustenUlazakURed prije otkaza — ne diraj UI.
        if (!dopustenUlazakURed || !dodijeljenaPartijaId) return;
        // Partija je već dodijeljena — ne vraćaj obični matchmaking.
        napustaRadiPartije = false;
        prijelazNaPartiju = false;
        greskaPrijelaza =
          'Prijelaz na stol nije uspio. Možeš nastaviti u dodijeljenu partiju ili izaći.';
      },
    });
  }

  function nastaviDodijeljenuPartiju() {
    if (!dodijeljenaPartijaId) return;
    greskaPrijelaza = null;
    pokreniPrijelazNaPartiju(dodijeljenaPartijaId, 'red_nastavi_dodijeljenu');
  }

  function pokreniOdbrojavanje(pocetakIso: string, partijaId: string) {
    if (odbrojavanjePartije) clearInterval(odbrojavanjePartije);
    // Ustajala najava (npr. povratak u red nakon napuštene partije) ne smije katapultirati igrača
    if (najavaPocetkaZastarjela(pocetakIso)) {
      return;
    }
    dodijeljenaPartijaId = partijaId;
    stanjeUcitano = true;
    // Zaustavi matchmaking timeout/retry — reconnect više ne smije red:udji.
    if (cekanjeStanjaTimeout) {
      clearTimeout(cekanjeStanjaTimeout);
      cekanjeStanjaTimeout = null;
    }
    const sidro = novoSidroOdbrojavanja();
    const maxSek = Math.max(1, Math.ceil(ODGODA_POCETKA_PARTIJE_MS / 1000));
    const deadlineMs = Date.parse(pocetakIso);
    if (dijagnostikaAktivna()) {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'countdown_mount',
        partijaId,
        faza: 'pocetak',
        deadlineIso: pocetakIso,
        putanja: '/red',
      });
    }
    if (Number.isFinite(deadlineMs)) {
      zakaziZvukoveOdbrojavanja({
        partijaId,
        faza: 'pocetak',
        deadlineKljuc: pocetakIso,
        deadlineMs,
        maxSek,
        koristiPomakSata: true,
      });
    }
    let prikazaniBroj: number | null = null;
    let zadnjiBroj: number | null = null;
    const azuriraj = () => {
      const tick = izracunajPrijelazniTick({
        deadlineIso: pocetakIso,
        maxSek,
        prikazana: prikazaniBroj,
        sidro,
        sadaMonotonicMs: performance.now(),
      });
      // Ne prikazuj 0 kao dodatnu sekundu — null = prijelaz / waiting.
      if (tick.prikazana != null) {
        countdown = tick.prikazana;
      }
      prikazaniBroj = tick.prikazana;
      if (dijagnostikaAktivna() && tick.prikazana !== zadnjiBroj) {
        zadnjiBroj = tick.prikazana;
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'tick',
          partijaId,
          faza: 'pocetak',
          deadlineIso: pocetakIso,
          broj: tick.prikazana,
          preostaloMsDateNow: Date.parse(pocetakIso) - Date.now(),
          preostaloMsPomakSata: tick.preostaloMs,
          pomakSataMs: dohvatiPomakSataMs(),
          detalj: 'broj_promjena',
        });
      }
      // HTML poll fallback: dijeli dedupe s Web schedule (zakazan/nastupio → skip).
      if (tick.prikazana != null) {
        const kljuc = kljucOdbrojavanjeTicka({
          partijaId,
          faza: 'pocetak',
          deadlineIso: pocetakIso,
          sekunda: tick.prikazana,
        });
        if (smijePustitiOdbrojavanjeTick(kljuc)) {
          postaviKontekstAudioOdbrojavanja({
            partijaId,
            faza: 'pocetak',
            deadlineIso: pocetakIso,
            broj: tick.prikazana,
          });
          try {
            pustiAudio('odbrojavanje-single-count-sound', {
              partijaId,
              faza: 'pocetak',
              deadlineIso: pocetakIso,
              broj: tick.prikazana,
            });
          } finally {
            postaviKontekstAudioOdbrojavanja(null);
          }
        }
      }
      if (tick.prikazana == null) {
        if (odbrojavanjePartije) clearInterval(odbrojavanjePartije);
        odbrojavanjePartije = null;
        otkaziZvukoveOdbrojavanja({
          partijaId,
          faza: 'pocetak',
          deadlineKljuc: pocetakIso,
        });
        igra.pocetakPartijeIso = null; // najava je potrošena - točno jedna navigacija po najavi
        // pocetak-partije svira stanje-igre na runda-otvorena (runda 1), ne ovdje —
        // early goto na runda-otvorena/stanje inače ugasi countdown prije ovog poziva.
        pokreniPrijelazNaPartiju(partijaId, 'red_countdown_istek', pocetakIso);
      }
    };
    odbrojavanjePartije = setInterval(azuriraj, 250);
    azuriraj();
  }

  // #208 A: napuštanje reda (Back / druga ruta) čisti session flag; refresh ne prolazi ovuda.
  beforeNavigate(({ to }) => {
    if (napustaRadiPartije) return;
    if (to?.url.pathname === '/red') return;
    if (to?.url.pathname.startsWith('/partija/')) return;
    ocistiAktivniPokusajReda();
  });

  onMount(() => {
    const montaza = ++generacijaMontaze;
    const aktivna = () => montaza === generacijaMontaze;

    if (data.obavijestLegacy) {
      obavijestLegacy = 'Ovaj način više nije dostupan kao javna igra. Premješteni ste u Brzu igru.';
    }

    // #208: popstate → layout označi blokadu; kratki mount ne smije emitirati red:udji.
    const blokiranPovijesniPovratak = potrosiBlokaduProlaznePovijesti();
    const imaNamjeru = potrosiNamjeruUlaskaURed();
    dopustenUlazakURed =
      !blokiranPovijesniPovratak &&
      smijeUcitiURed({
        imaNamjeru,
        imaAktivniPokusaj: imaAktivniPokusajReda(),
        dopustiColdOpen: true,
      });

    // Odmah označi aktivni pokušaj — refresh prije ACK-a ne smije izgubiti join kontekst.
    if (dopustenUlazakURed) oznaciAktivniPokusajReda();

    preloadKodaRutePartije();
    zagrijGameplayZvukove();
    pokreniSlusateljeIgre();
    const socket = dohvatiSocket();

    const naStanjeReda = (novoStanje: StanjeReda) => {
      if (!aktivna() || !dopustenUlazakURed) return;
      if (novoStanje.mod !== trazeneMod || !novoStanje.mjesta.some((mjesto) => mjesto?.igracId === novoStanje.mojIgracId)) return;
      // Tijekom odbrojavanja/prijelaza: ugasi matchmaking timeout, ali ne oznaci/ne resetaj join.
      if (countdown !== null || prijelazNaPartiju || dodijeljenaPartijaId) {
        if (cekanjeStanjaTimeout) clearTimeout(cekanjeStanjaTimeout);
        cekanjeStanjaTimeout = null;
        // partija:pocetak može stići prije red:stanje — skeleton ne smije sakriti countdown/recovery.
        stanjeUcitano = true;
        stanje = novoStanje;
        return;
      }
      if (cekanjeStanjaTimeout) clearTimeout(cekanjeStanjaTimeout);
      cekanjeStanjaTimeout = null;
      brojPokusajaUlaska = 0;
      stanjeUcitano = true;
      oznaciAktivniPokusajReda();
      const noviIgraci = new Set(
        novoStanje.mjesta.filter(Boolean).map((mjesto) => `${mjesto!.nadimak}:${mjesto!.avatarId}`),
      );
      if (prethodniIgraci) {
        if ([...noviIgraci].some((igracId) => !prethodniIgraci!.has(igracId))) pustiAudio('ulazak-u-sobu');
        if ([...prethodniIgraci].some((igracId) => !noviIgraci.has(igracId))) pustiAudio('izlazak-iz-sobe');
      }
      prethodniIgraci = noviIgraci;
      stanje = novoStanje;
    };
    const naGresku = (greska: PayloadGreska) => {
      if (!aktivna() || !dopustenUlazakURed) return;
      if (greska.kod === 'EMAIL_NIJE_POTVRDEN') {
        if (cekanjeStanjaTimeout) clearTimeout(cekanjeStanjaTimeout);
        cekanjeStanjaTimeout = null;
        ulazakPoslan = false;
        ocistiAktivniPokusajReda();
        void goto('/potvrdi-email');
        return;
      }
      if (greska.kod === 'JAVNI_RED_NEDOSTUPAN') {
        if (cekanjeStanjaTimeout) clearTimeout(cekanjeStanjaTimeout);
        cekanjeStanjaTimeout = null;
        ulazakPoslan = false;
        poruka = greska.poruka;
        stanjeUcitano = true;
        void goto(putanjaBrzeIgre());
        return;
      }
      poruka = greska.poruka;
      stanjeUcitano = true;
    };
    const naGreskuVeze = () => {
      if (!aktivna() || !dopustenUlazakURed) return;
      ulazakPoslan = false;
      poruka = 'Dogodila se pogreška prilikom stavljanja u red čekanja. Pokušaj osvježiti stranicu.';
      stanjeUcitano = true;
    };
    const naPrekidVeze = () => {
      if (!aktivna()) return;
      ulazakPoslan = false;
    };
    const naStanjePartije = (stanjePartije: StanjePartije) => {
      if (!aktivna() || !dopustenUlazakURed) return;
      // Tijekom lobby odbrojavanja ostani na /red — inače bi bilo dvostruko 3-2-1.
      if (stanjePartije.zavrsena) return;
      if (stanjePartije.runda === 0 && countdown !== null) return;
      if (prijelazNaPartiju) return;
      pokreniPrijelazNaPartiju(
        stanjePartije.partijaId,
        'red_stanje',
        igra.pocetakPartijeIso ?? undefined,
      );
    };
    const naRunduOtvorenu = (_runda: RundaOtvorena) => {
      if (!aktivna() || !dopustenUlazakURed) return;
      if (!igra.partijaId) return;
      const deadlineIso = igra.pocetakPartijeIso ?? undefined;
      if (odbrojavanjePartije) {
        clearInterval(odbrojavanjePartije);
        odbrojavanjePartije = null;
      }
      // Ne nullaj countdown — zadrži zadnji stabilni prikaz do montaže stola.
      igra.pocetakPartijeIso = null;
      pokreniPrijelazNaPartiju(igra.partijaId, 'red_runda_otvorena', deadlineIso);
    };
    const naPocetakPartije = (pocetak: PocetakPartije) => {
      if (!aktivna() || !dopustenUlazakURed) return;
      const mod = pocetak.mod ?? trazeneMod;
      // Brza igra uvijek šalje string rok; null je samo Client Ready priprema (trenutno nije u redu).
      if (!pocetak.pocetakIso) return;
      if (mod !== trazeneMod || najavaPocetkaZastarjela(pocetak.pocetakIso)) return;
      // Lobby zadržava red ulaska iz red:stanje; shuffled sjedala vidi se tek na /partija.
      pokreniOdbrojavanje(pocetak.pocetakIso, pocetak.partijaId);
    };
    socket.on('red:stanje', naStanjeReda);
    socket.on('partija:pocetak', naPocetakPartije);
    socket.on('partija:stanje', naStanjePartije);
    socket.on('partija:runda-otvorena', naRunduOtvorenu);
    socket.on('greska', naGresku);
    socket.on('connect_error', naGreskuVeze);
    socket.on('disconnect', naPrekidVeze);
    const udjiURed = () => {
      if (!aktivna() || !dopustenUlazakURed) return;
      // Nakon dodjele/odbrojavanja/prijelaza — samo sync partije, nikad ponovni red:udji.
      if (dodijeljenaPartijaId || prijelazNaPartiju || countdown !== null) {
        socket.emit('partija:stanje');
        return;
      }
      if (ulazakPoslan) return;
      ulazakPoslan = true;
      socket.emit('partija:stanje');
      if (cekanjeStanjaTimeout) clearTimeout(cekanjeStanjaTimeout);
      cekanjeStanjaTimeout = setTimeout(() => {
        if (!aktivna() || !dopustenUlazakURed) return;
        if (dodijeljenaPartijaId || prijelazNaPartiju || countdown !== null) {
          cekanjeStanjaTimeout = null;
          return;
        }
        if (brojPokusajaUlaska === 0) {
          ulazakPoslan = false;
          brojPokusajaUlaska = 1;
          poruka = null;
          udjiURed();
          return;
        }
        ulazakPoslan = false;
        poruka = 'Dogodila se pogreška prilikom stavljanja u red čekanja. Pokušaj osvježiti stranicu.';
        stanjeUcitano = true;
        cekanjeStanjaTimeout = null;
      }, 5000);
      socket.emit('red:udji', { mod: trazeneMod, pravila: trazenaPravila }, (potvrdenoStanje) => {
        if (!aktivna() || !dopustenUlazakURed) return;
        if (potvrdenoStanje) {
          naStanjeReda(potvrdenoStanje);
        } else {
          naGreskuVeze();
        }
      });
    };
    socket.on('connect', udjiURed);
    if (socket.connected) udjiURed();
    aktivirajAudio();
    pustiAudio('ulazak-u-sobu');

    return () => {
      generacijaMontaze += 1;
      if (cekanjeStanjaTimeout) clearTimeout(cekanjeStanjaTimeout);
      socket.off('connect', udjiURed);
      socket.off('red:stanje', naStanjeReda);
      socket.off('partija:pocetak', naPocetakPartije);
      socket.off('partija:stanje', naStanjePartije);
      socket.off('partija:runda-otvorena', naRunduOtvorenu);
      socket.off('greska', naGresku);
      socket.off('connect_error', naGreskuVeze);
      socket.off('disconnect', naPrekidVeze);
    };
  });

  onDestroy(() => {
    if (odbrojavanjePartije) {
      clearInterval(odbrojavanjePartije);
      odbrojavanjePartije = null;
    }
    otkaziZvukoveOdbrojavanja({ faza: 'pocetak' });
    // Odustanak / napuštanje — ugasi i in-flight HTML fallback; ne diraj prijelaz na stol.
    if (!napustaRadiPartije) zaustaviSveZvukove();
    // Ne čisti aktivni flag ovdje — refresh mora preživjeti; beforeNavigate/odustani čiste.
    if (dopustenUlazakURed) {
      dohvatiSocket().emit('red:izadji');
    }
  });

  function odustani() {
    // #208 B: sinkrono invalidiraj prije goto — kasni ACK/match/countdown ne smiju navigirati.
    napustaRadiPartije = false;
    prijelazNaPartiju = false;
    dodijeljenaPartijaId = null;
    greskaPrijelaza = null;
    generacijaMontaze += 1;
    ocistiAktivniPokusajReda();
    otkaziAktivnuNavigacijuPartije();
    if (odbrojavanjePartije) {
      clearInterval(odbrojavanjePartije);
      odbrojavanjePartije = null;
    }
    countdown = null;
    if (cekanjeStanjaTimeout) {
      clearTimeout(cekanjeStanjaTimeout);
      cekanjeStanjaTimeout = null;
    }
    // Emitiraj izlaz odmah; dopusten ostaje true dok destroy ne pošalje (idempotentno).
    if (dopustenUlazakURed) {
      dohvatiSocket().emit('red:izadji');
    }
    dopustenUlazakURed = false;
    zaustaviSveZvukove();
    void goto('/', { replaceState: true });
  }
</script>

<svelte:head>
  <title>Čekaonica | Kaladont</title>
</svelte:head>

{#if !stanjeUcitano || !stanjeUskladjeno}
  <RedCekanjaKostur ukupnoMjesta={ukupnoMjesta} />
{:else}
<main class="red-sadrzaj">
{#if greskaPrijelaza && dodijeljenaPartijaId}
  <h1 data-testid="red-prijelaz-greska">Partija je spremna</h1>
  <p role="alert">{greskaPrijelaza}</p>
  <div class="akcije-prijelaza">
    <button type="button" class="primarni-gumb" data-testid="red-nastavi-partiju" onclick={nastaviDodijeljenuPartiju}>
      Nastavi u partiju
    </button>
    <button type="button" class="sporedni-gumb" onclick={odustani}>Izađi</button>
  </div>
{:else if countdown !== null}
  <h1 data-testid="red-odbrojavanje" aria-live="polite">Svi igrači su tu! Igra kreće za {countdown}…</h1>
  {#if tekstNajavePrvog}
    <p class="najava-prvog-igraca" data-testid="najava-prvog-igraca" aria-live="polite">{tekstNajavePrvog}</p>
  {/if}
{:else if !prijelazNaPartiju}
  <h1>Čekamo još {preostaloIgraca} {preostaloIgraca === 1 ? 'igrač' : 'igrača'}...</h1>
{/if}

<p class="oznaka-izbora" data-testid="red-oznaka-izbora">{naslovLobbyja}</p>
<p class="objasnjenje-reda">{objasnjenjeLobbyja}</p>

{#if obavijestLegacy}
  <p role="status">{obavijestLegacy}</p>
{/if}

{#if poruka}
  <p role="alert">{poruka}</p>
{/if}

<p class="prosjek-cekanja">Prosječno čekanje: ~{stanje.prosjekCekanjaSek} s</p>

<ul class="mjesta">
  {#each stanje.mjesta as mjesto, indeks (indeks)}
    <li
      class:zauzeto={mjesto !== null}
      class:prazno-mjesto={mjesto === null}
      class:moje-sjedalo={mjesto?.igracId === stanje.mojIgracId}
    >
      {#if mjesto}
        <Avatar
          avatarId={mjesto.avatarId}
          avatarConfig={mjesto.avatarConfig}
          avatarSlikaHash={mjesto.jeBot ? null : mjesto.avatarSlikaHash}
          rang={mjesto.jeBot ? null : mjesto.rang}
          gost={mjesto.jeGost}
          velicina={84}
          vanjskaSlika={mjesto.jeBot ? putanjaBotAvatara({ jeBot: true, nadimak: mjesto.nadimak, igracId: mjesto.igracId }) : null}
          opisSlike={mjesto.jeBot ? `Bot: ${formatirajNadimakBota(mjesto.nadimak)}` : null}
        />
        <div class="podaci">
          <strong>
            {#if mjesto.jeBot}
              <NadimakBota nadimak={mjesto.nadimak} />
            {:else}
              {mjesto.nadimak}
            {/if}
            {#if mjesto.igracId === stanje.mojIgracId}<span class="oznaka-ti">TI</span>{/if}
          </strong>
          {#if !mjesto.jeBot}
            <span class="rang-i-razina">{mjesto.rang ?? 'Piskaralo'}</span>
            <span class="statistika-lobbyja"><span>Prosjek bodova: {mjesto.prosjekBodova.toFixed(2)}</span><span>Pobjede: {mjesto.postotakPobjeda.toFixed(0)}%</span><span>Odigrane igre: {mjesto.odigrane}</span></span>
            <span class="razina-oznaka">LVL {mjesto.razina}</span>
          {/if}
        </div>
      {:else}
        <span class="prazno">Prazno mjesto</span>
      {/if}
    </li>
  {/each}
</ul>

{#if !prijelazNaPartiju && !greskaPrijelaza && countdown === null}
  <button type="button" class="odustani-gumb" onclick={odustani}>Odustani</button>
{/if}

<Zanimljivosti />
</main>
{/if}

<style>
  .najava-prvog-igraca {
    margin: 0 0 8px;
    color: var(--boja-tekst-osnovni);
    font-weight: 700;
    text-align: center;
  }
  .mjesta {
    list-style: none;
    padding: 0;
    display: grid;
    gap: 12px;
  }

  .mjesta li {
    position: relative;
    min-height: 108px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    border-radius: var(--radijus-kartica);
  }

  .mjesta li.zauzeto {
    background: var(--boja-povrsina);
  }

  .mjesta li.moje-sjedalo {
    border: 2px solid var(--boja-isticanje-slova);
    background: var(--boja-povrsina-2);
  }

  .oznaka-ti {
    display: inline-block;
    margin-left: 6px;
    padding: 2px 6px;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-isticanje-slova);
    color: #1a1815;
    font-size: var(--tekst-mikro);
    line-height: 1;
    letter-spacing: 0.04em;
    vertical-align: middle;
  }

  .objasnjenje-reda {
    margin: 0 0 8px;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
  }

  .mjesta li.prazno-mjesto {
    min-height: 108px;
    justify-content: center;
    border: 1px dashed var(--boja-tekst-sekundarni);
    background: transparent;
  }

  .podaci {
    display: flex;
    flex-direction: column;
    font-size: var(--tekst-mali);
  }

  .rang-i-razina { color: var(--boja-tekst-sekundarni); }
  .statistika-lobbyja { display: flex; gap: 8px; color: var(--boja-tekst-sekundarni); }
  .razina-oznaka { position: absolute; right: 14px; bottom: 12px; color: var(--boja-isticanje-tekst); font-size: var(--tekst-mikro); font-weight: 700; }

  @media (max-width: 999px) {
    .statistika-lobbyja { flex-direction: column; gap: 1px; margin-top: 3px; }
  }

  .prazno {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
  }

  .red-sadrzaj {
    max-width: 327px;
    margin: 0 auto;
    padding-top: 16px;
  }

  @media (min-width: 1000px) {
    .red-sadrzaj {
      max-width: 100%;
    }
  }

  h1 {
    margin: 0 0 8px;
    font-size: var(--naslov-3);
    color: var(--boja-tekst-osnovni);
  }

  .oznaka-izbora {
    margin: 0 0 12px;
    color: var(--boja-mint-tamni);
    font-size: var(--tekst-mali);
    font-weight: 800;
  }

  .prosjek-cekanja {
    margin: 0 0 24px;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
  }

  .akcije-prijelaza {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin: 8px 0 16px;
  }
  .primarni-gumb,
  .sporedni-gumb {
    display: inline-flex;
    align-items: center;
    border-radius: var(--radijus-kontrola);
    padding: 10px 20px;
    font-size: var(--tekst-baza);
    font-weight: 700;
    cursor: pointer;
  }
  .primarni-gumb {
    background: var(--boja-akcent);
    border: 1px solid var(--boja-akcent);
    color: #1a1815;
  }
  .sporedni-gumb {
    background: none;
    border: 1px solid var(--boja-akcent);
    color: var(--boja-akcent);
  }

  .odustani-gumb {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 12px;
    background: none;
    border: 1px solid var(--boja-akcent);
    color: var(--boja-akcent);
    border-radius: var(--radijus-kontrola);
    padding: 10px 24px;
    font-size: var(--tekst-baza);
    font-weight: 700;
    cursor: pointer;
  }
</style>
