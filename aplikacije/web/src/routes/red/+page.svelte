<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { beforeNavigate, goto } from '$app/navigation';
  import { dohvatiSocket } from '$lib/socket.js';
  import {
    jeDijalogZauzeteSobeOtvoren,
    obavijestOZauzetojSobi,
    zabiljeziNastavakNakonSobe,
  } from '$lib/zauzeta-privatna-soba.js';
  import Zanimljivosti from '$lib/komponente/Zanimljivosti.svelte';
  import { dohvatiStanjeIgre, pokreniSlusateljeIgre } from '$lib/stanje-igre.svelte.js';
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
  import type { ModPartije, PayloadGreska, PocetakPartije, PravilnikPartije, RundaOtvorena, StanjeOnlineLjudi, StanjePartije, StanjeReda } from 'zajednicko';
  import { BRZA_IGRA, javnaSjedalaZaMod, ODGODA_POCETKA_PARTIJE_MS } from 'zajednicko';
  import { PRIKAZ_BOTA } from '$lib/prikaz-imena.js';
  import { putanjaJavnogReda } from '$lib/igraj-rute.js';
  import {
    TEKST_BOTOVI_POPUNJAVAJU,
    TEKST_CEKAMO_SLOBODNOG_BOTA,
    TEKST_POPUNI_ODMAH,
    TEKST_POPUNA_SAMO_SAM,
    brojLjudiURedu,
    kantaCekanjaSek,
    kantaLjudiURedu,
    kantaOnlineLjudi,
    popunaBotovaAktivna,
    preostaloDoUlaskaBotaMs,
    sekundeDoUlaskaBota,
    smijePrikazatiGumbPopune,
    tekstOdbrojavanjaBota,
    tekstOnlineIgraca,
    trebaObjasnjenjePopune,
  } from '$lib/red-cekaonica-prikaz.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';
  import { trebaPoslatiRedOdustani } from '$lib/red-umami-odustani.js';

  let { data } = $props();
  const igra = dohvatiStanjeIgre();

  /** Javni lobby prati aktivni URL (Klasični Dvoboj ili Troboj). */
  const trazeneMod = $derived((data.mod ?? BRZA_IGRA.mod) satisfies ModPartije);
  const trazenaPravila = $derived((data.pravila ?? BRZA_IGRA.pravila) satisfies PravilnikPartije);
  const ukupnoMjesta = $derived(javnaSjedalaZaMod(trazeneMod));

  let stanje = $state<StanjeReda>({
    mojIgracId: '',
    mod: data.mod ?? BRZA_IGRA.mod,
    mjesta: Array.from({ length: javnaSjedalaZaMod(data.mod ?? BRZA_IGRA.mod) }, () => null),
    prosjekCekanjaSek: 0,
  });
  let poruka = $state<string | null>(null);
  let obavijestLegacy = $state<string | null>(null);
  let countdown = $state<number | null>(null);
  let botCountdownSek = $state<number | null>(null);
  let onlineLjudi = $state<number | null>(null);
  let popunaOdmahUTijeku = $state(false);
  let popunaOdmahUspjela = false;
  let rokBotaPrimljenUMs = 0;
  let odbrojavanjeBota: ReturnType<typeof setInterval> | null = null;
  let umamiUlazakPoslan = false;
  let umamiOnlinePoslan = false;
  let umamiOdustaniPoslan = false;
  let usaoUCekaonicuMs = 0;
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
  const prikaziGumbPopune = $derived(smijePrikazatiGumbPopune(stanje));
  const prikaziObjasnjenjePopune = $derived(trebaObjasnjenjePopune(stanje));
  const prikaziCopyBotova = $derived(popunaBotovaAktivna(stanje));
  const tekstCekanja = $derived(
    preostaloIgraca === 1 ? 'Čeka se još 1 igrač' : `Čekamo ${preostaloIgraca} igrača`,
  );
  const stanjeUskladjeno = $derived(stanje.mod === trazeneMod);
  const objasnjenjeLobbyja = 'Igra utječe na rang i mjesto na ljestvici.';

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

  function zabiljeziRedOdustaniAkoTreba(ulaz: {
    razlog: 'odustani' | 'navigacija';
    toPathname?: string | null;
    willUnload?: boolean;
    type?: string | null;
  }): void {
    if (!trebaPoslatiRedOdustani({
      vecPoslano: umamiOdustaniPoslan,
      usaoURed: umamiUlazakPoslan,
      napustaRadiPartije,
      prijelazNaPartiju,
      razlog: ulaz.razlog,
      toPathname: ulaz.toPathname,
      willUnload: ulaz.willUnload,
      type: ulaz.type,
    })) return;
    umamiOdustaniPoslan = true;
    zabiljeziUmamiDogadjaj('red-odustani', {
      ljudi_u_redu: kantaLjudiURedu(brojLjudiURedu(stanje)),
      online_ljudi: kantaOnlineLjudi(onlineLjudi ?? 1),
    });
  }

  // #208 A: napuštanje reda (Back / druga ruta) čisti session flag; refresh ne prolazi ovuda.
  beforeNavigate(({ to, willUnload, type }) => {
    zabiljeziRedOdustaniAkoTreba({
      razlog: 'navigacija',
      toPathname: to?.url.pathname,
      willUnload,
      type,
    });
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
        uskladiPrikazCekaonice(novoStanje);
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
      uskladiPrikazCekaonice(novoStanje);
      // Neuspjeli start vraća igrača u red; tada ponovno dopusti popunu.
      if (popunaOdmahUspjela && countdown === null && !prijelazNaPartiju && !dodijeljenaPartijaId) {
        popunaOdmahUspjela = false;
        popunaOdmahUTijeku = false;
      }
    };
    const naOnlineStanje = (payload: StanjeOnlineLjudi) => {
      if (!aktivna() || !dopustenUlazakURed) return;
      if (typeof payload?.onlineLjudi === 'number') {
        onlineLjudi = payload.onlineLjudi;
        zabiljeziUmamiOnlineAkoTreba();
      }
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
      if (greska.kod === 'VEC_U_SOBI') {
        if (cekanjeStanjaTimeout) clearTimeout(cekanjeStanjaTimeout);
        cekanjeStanjaTimeout = null;
        ulazakPoslan = false;
        poruka = null;
        stanjeUcitano = true;
        zabiljeziNastavakNakonSobe(() => udjiURed());
        obavijestOZauzetojSobi();
        return;
      }
      if (greska.kod === 'JAVNI_RED_NEDOSTUPAN') {
        if (cekanjeStanjaTimeout) clearTimeout(cekanjeStanjaTimeout);
        cekanjeStanjaTimeout = null;
        ulazakPoslan = false;
        poruka = greska.poruka;
        stanjeUcitano = true;
        void goto(putanjaJavnogReda(trazeneMod, trazenaPravila));
        return;
      }
      poruka = greska.poruka;
      stanjeUcitano = true;
    };
    const naGreskuVeze = () => {
      if (!aktivna() || !dopustenUlazakURed) return;
      ulazakPoslan = false;
      if (countdown === null && !prijelazNaPartiju && !dodijeljenaPartijaId) {
        popunaOdmahUspjela = false;
        popunaOdmahUTijeku = false;
      }
      poruka = 'Dogodila se pogreška prilikom stavljanja u red čekanja. Pokušaj osvježiti stranicu.';
      stanjeUcitano = true;
    };
    const naPrekidVeze = () => {
      if (!aktivna()) return;
      ulazakPoslan = false;
      // Izgubljeni ack ne smije ostaviti gumb popune trajno onemogućen nakon reconnecta.
      if (countdown === null && !prijelazNaPartiju && !dodijeljenaPartijaId) {
        popunaOdmahUspjela = false;
        popunaOdmahUTijeku = false;
      }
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
    socket.on('online:stanje', naOnlineStanje);
    socket.on('partija:pocetak', naPocetakPartije);
    if (odbrojavanjeBota) clearInterval(odbrojavanjeBota);
    odbrojavanjeBota = setInterval(azurirajOdbrojavanjeBota, 250);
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
        } else if (!jeDijalogZauzeteSobeOtvoren()) {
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
      socket.off('online:stanje', naOnlineStanje);
      socket.off('partija:pocetak', naPocetakPartije);
      if (odbrojavanjeBota) {
        clearInterval(odbrojavanjeBota);
        odbrojavanjeBota = null;
      }
      socket.off('partija:stanje', naStanjePartije);
      socket.off('partija:runda-otvorena', naRunduOtvorenu);
      socket.off('greska', naGresku);
      socket.off('connect_error', naGreskuVeze);
      socket.off('disconnect', naPrekidVeze);
    };
  });

  onDestroy(() => {
    if (odbrojavanjeBota) {
      clearInterval(odbrojavanjeBota);
      odbrojavanjeBota = null;
    }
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

  function azurirajOdbrojavanjeBota() {
    if (stanje.cekaSlobodnogBota || !stanje.sljedeciBotUlazIso) {
      botCountdownSek = null;
      return;
    }
    const preostalo = preostaloDoUlaskaBotaMs({
      sljedeciBotUlazIso: stanje.sljedeciBotUlazIso,
      serverVrijemeIso: stanje.serverVrijemeIso,
      primljenoUMs: rokBotaPrimljenUMs,
      sadaMs: Date.now(),
    });
    botCountdownSek = preostalo == null ? null : sekundeDoUlaskaBota(preostalo);
  }

  function uskladiPrikazCekaonice(novoStanje: StanjeReda) {
    rokBotaPrimljenUMs = Date.now();
    if (typeof novoStanje.onlineLjudi === 'number') onlineLjudi = novoStanje.onlineLjudi;
    azurirajOdbrojavanjeBota();
    if (!umamiUlazakPoslan) {
      umamiUlazakPoslan = true;
      usaoUCekaonicuMs = Date.now();
      zabiljeziUmamiDogadjaj('red-ulazak', {
        ljudi_u_redu: kantaLjudiURedu(brojLjudiURedu(novoStanje)),
        online_ljudi: kantaOnlineLjudi(novoStanje.onlineLjudi ?? onlineLjudi ?? 1),
      });
    }
    zabiljeziUmamiOnlineAkoTreba();
  }

  function zabiljeziUmamiOnlineAkoTreba() {
    if (umamiOnlinePoslan || onlineLjudi == null) return;
    umamiOnlinePoslan = true;
    zabiljeziUmamiDogadjaj('red-online', { online_ljudi: kantaOnlineLjudi(onlineLjudi) });
  }

  function popuniOdmahBotovima() {
    if (!prikaziGumbPopune || popunaOdmahUTijeku || countdown !== null || prijelazNaPartiju) return;
    popunaOdmahUTijeku = true;
    popunaOdmahUspjela = false;
    const montaza = generacijaMontaze;
    dohvatiSocket().emit('red:popuni-botove', {}, (ishod) => {
      if (montaza !== generacijaMontaze) return;
      if (!ishod || !ishod.ok) {
        popunaOdmahUTijeku = false;
        popunaOdmahUspjela = false;
        if (ishod && !ishod.ok) poruka = ishod.poruka;
        return;
      }
      // Uspjeh: gumb ostaje zaključan dok ne stigne partija:pocetak / countdown.
      popunaOdmahUspjela = true;
      const cekanjeSek = usaoUCekaonicuMs > 0 ? Math.max(0, Math.round((Date.now() - usaoUCekaonicuMs) / 1000)) : 0;
      zabiljeziUmamiDogadjaj('red-popuni-botove', {
        ljudi_u_redu: '1',
        cekanje_s: kantaCekanjaSek(cekanjeSek),
      });
    });
  }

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
      zabiljeziRedOdustaniAkoTreba({ razlog: 'odustani' });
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
  <h1 data-testid="red-odbrojavanje" aria-live="polite">Igra kreće za {countdown}</h1>
{:else if !prijelazNaPartiju}
  <h1 data-testid="red-cekanje">{tekstCekanja}<span class="tockice-cekanja"><span>.</span><span>.</span><span>.</span></span></h1>
{/if}

<p class="objasnjenje-reda">{objasnjenjeLobbyja}</p>

{#if obavijestLegacy}
  <p role="status">{obavijestLegacy}</p>
{/if}

{#if poruka}
  <p role="alert">{poruka}</p>
{/if}

{#if prikaziCopyBotova}
  <p class="objasnjenje-botova">{TEKST_BOTOVI_POPUNJAVAJU}</p>
{/if}
{#if stanje.cekaSlobodnogBota}
  <p class="bot-countdown" data-testid="red-bot-countdown" aria-live="polite">{TEKST_CEKAMO_SLOBODNOG_BOTA}</p>
{:else if botCountdownSek !== null}
  <p class="bot-countdown" data-testid="red-bot-countdown" aria-live="polite">{tekstOdbrojavanjaBota(botCountdownSek)}</p>
{/if}
{#if onlineLjudi !== null}
  <p class="online-brojac" data-testid="red-online-brojac">{tekstOnlineIgraca(onlineLjudi)}</p>
{/if}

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
          opisSlike={mjesto.jeBot ? PRIKAZ_BOTA : null}
        />
        <div class="podaci">
          <strong>
            {#if mjesto.jeBot}
              <NadimakBota nadimak={mjesto.nadimak} />
            {:else}
              {mjesto.nadimak}
            {/if}
            {#if mjesto.igracId === stanje.mojIgracId && mjesto.jeGost}<span class="oznaka-ti">TI</span>{/if}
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

{#if !greskaPrijelaza}
  {#if prikaziGumbPopune}
    <button
      type="button"
      class="popuni-gumb"
      data-testid="red-popuni-botove"
      disabled={popunaOdmahUTijeku || countdown !== null || prijelazNaPartiju}
      onclick={popuniOdmahBotovima}
    >{TEKST_POPUNI_ODMAH}</button>
  {:else if prikaziObjasnjenjePopune}
    <p class="popuna-objasnjenje" data-testid="red-popuna-objasnjenje">{TEKST_POPUNA_SAMO_SAM}</p>
  {/if}
  <button
    type="button"
    class="odustani-gumb"
    disabled={countdown !== null || prijelazNaPartiju}
    onclick={odustani}
  >Odustani</button>
{/if}

<Zanimljivosti />
</main>
{/if}

<style>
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
    margin: 0 0 4px;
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
    padding-top: 56px;
  }

  @media (min-width: 1000px) {
    .red-sadrzaj {
      max-width: 100%;
    }
  }

  h1 {
    margin: 0 0 4px;
    font-size: var(--naslov-3);
    color: var(--boja-tekst-osnovni);
  }

  .tockice-cekanja {
    display: inline-block;
    width: 1.2em;
    white-space: nowrap;
    text-align: left;
  }

  .tockice-cekanja span {
    display: inline-block;
    width: 0.38em;
    text-align: center;
    animation: tockica-cekanja 1.2s ease-in-out infinite;
  }

  .tockice-cekanja span:nth-child(2) { animation-delay: 0.2s; }
  .tockice-cekanja span:nth-child(3) { animation-delay: 0.4s; }

  @keyframes tockica-cekanja {
    0%, 100% { opacity: 0.25; }
    50% { opacity: 1; }
  }

  @media (prefers-reduced-motion: reduce) {
    .tockice-cekanja span {
      animation: none;
      opacity: 1;
    }
  }

  @media (max-width: 999px) {
    .red-sadrzaj h1 {
      font-size: 26px;
    }
  }

  .objasnjenje-botova,
  .bot-countdown,
  .online-brojac,
  .popuna-objasnjenje {
    margin: 0 0 8px;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
  }

  .popuni-gumb {
    display: inline-flex;
    align-items: center;
    margin-top: 12px;
    margin-right: 8px;
    background: var(--boja-akcent);
    border: 1px solid var(--boja-akcent);
    color: #1a1815;
    border-radius: var(--radijus-kontrola);
    padding: 10px 24px;
    font-size: var(--tekst-baza);
    font-weight: 700;
    cursor: pointer;
  }

  .popuni-gumb:disabled {
    opacity: 0.45;
    cursor: default;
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

  .odustani-gumb:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
