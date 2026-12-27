<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import { page } from '$app/stores';
  import { beforeNavigate, goto, pushState } from '$app/navigation';
  import { api } from '$lib/api.js';
  import { dohvatiSocket, dohvatiStanjeVeze } from '$lib/socket.js';
  import {
    emitirajIzlazakIzPrivatneSobe,
    jePrivatnaPartijaJosAktivna,
    trebaNapustitiPrivatnuSobuPriOdlasku,
  } from '$lib/privatna-soba-izlazak.js';
  import { dohvatiAuthToken, jeRegistriranKorisnik } from '$lib/identitet.js';
  import { prikaziRegistracijuNaZavrsetku } from '$lib/naslovnica-napredak.js';
  import { prikaziNapredakTituleNaZavrsetku } from '$lib/napredak-titule.js';
  import NapredakTituleZavrsetak from '$lib/komponente/NapredakTituleZavrsetak.svelte';
  import GumbPodijeli from '$lib/komponente/GumbPodijeli.svelte';
  import TreningZavrsetakAkcije from '$lib/komponente/TreningZavrsetakAkcije.svelte';
  import OnboardingSljedeciKoraci from '$lib/komponente/OnboardingSljedeciKoraci.svelte';
  import { zabiljeziZavrsenuStvarnuIgru } from '$lib/odigrane-stvarne-igre.js';
  import {
    odaberiBrojRijeciZaDijeljenje,
    odaberiPotezeZaBrojanje,
    sastaviUlazDijeljenjaPartije,
    tekstDijeljenjaPartije,
  } from '$lib/dijeljenje/indeks.js';
  import EfemerniToast from '$lib/komponente/EfemerniToast.svelte';
  import {
    postaviBlokaduEfemernogToasta,
    postaviKontekstCekanjaProfila,
    postaviVeteranSnimku,
    resetirajEfemerneToastoveZaPartiju,
    zabiljeziEfemerniPrihvat,
    zabiljeziEfemerniZavrsetak,
    zabiljeziEfemernuEliminaciju,
  } from '$lib/efemerni-toastovi.svelte.js';
  import {
    kljucEliminacijeZaEfemerni,
    procitajCekajuceProfilToastove,
    procitajKontekstCekanjaProfila,
    profilSpremanZaEfemernuSnimku,
    profilUkljucujeAktualnuJavnuPartiju,
    spojiKontekstCekanjaProfila,
    stanjePrijeIzDnkPrije,
    storageEfemernihToastova,
    veteranIzProfila,
  } from '$lib/efemerni-toastovi.js';
  import {
    jeAktivnaFazaGameplaya,
    tekstDesktopLabeleSjedala,
    tekstMobilnogOverlayReda,
    timerJePojacanNaLokalnomAvataru,
  } from '$lib/indikator-poteza.js';
  import {
    aktivniIgracJeBot,
    botRazmislja as izracunajBotRazmislja,
    TEKST_BOT_RAZMISLJA,
    tekstCekanjaPoteza,
    tekstLabeleBotSjedala,
  } from '$lib/bot-razmislja.js';
  import {
    kljucGasenjaFirstTimeHinta,
    profilSpremanZaFirstTimeHint,
    smijePrikazatiFirstTimeHint,
    tekstFirstTimeHinta,
    trebaPricekatiNaknadniProfilZaHint,
  } from '$lib/first-time-hint.js';
  import { osigurajProfil, stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import { dohvatiStanjeIgre, napustiLokalnuPartiju, ocistiGameplayKonfete, postaviStolReakcijeAktivne, preuzmiPendingReakcije, primijeniE2EDogadaj, zatraziSinkronizacijuPartije, zatraziSinkronizacijuRutePartije } from '$lib/stanje-igre.svelte.js';
  import { oznaciPartijuDostupnom } from '$lib/stanje-veze.svelte.js';
  import {
    akcijaNakonPregledaZavrsenePartije,
    jePartijaPoznatoZavrsena,
    odlukaPrikazaRutePartije,
    oznaciPartijuZavrsenom,
    trebaOcistitiStorePriNavigaciji,
  } from '$lib/zavrsene-partije.js';
  import {
    jeGameplayZavrsen,
    odaberiDeadlineRezultata,
    smijeOtkritiKonacneRezultate,
    smijePrikazatiPromatraca,
    smijePrikazatiSpremanje,
    trebaZavrsniSazetak,
  } from '$lib/zavrsni-prijelaz.js';
  import {
    jeUlazPartijePopstate,
    potrosiUlazPartijePopstate,
  } from '$lib/ulaz-partije-povijest.js';
  import Avatar from '$lib/komponente/Avatar.svelte';
  import IkonaPosalji from '$lib/komponente/IkonaPosalji.svelte';
  import TimerPrsten from '$lib/komponente/TimerPrsten.svelte';
  import TimerCrta from '$lib/komponente/TimerCrta.svelte';
  import CekanjeReda from '$lib/komponente/CekanjeReda.svelte';
  import MobilniStol from '$lib/komponente/MobilniStol.svelte';
  import PocetnoOdbrojavanje from '$lib/komponente/PocetnoOdbrojavanje.svelte';
  import PojamPomoc from '$lib/komponente/PojamPomoc.svelte';
  import Header from '$lib/komponente/Header.svelte';
  import DijagnostikaViewportOverlay from '$lib/komponente/DijagnostikaViewportOverlay.svelte';
  import {
    cekaClientReady,
    oslobodiPripremuPocetka,
    oznaciSpremanPoslan,
    potvrdiOdbrojavanjePocetka,
    smijePoslatiPartijaSpreman,
    SPREMAN_RETRY_MS,
  } from '$lib/priprema-pocetka.js';
  import { pokaziUspjeh } from '$lib/uspjeh-obavijest.svelte.js';
  import {
    kratkiSazetakNeuspjehaIzazova,
    procitajZadnjiChallengeId,
    tekstUvjetaBezPogreske,
  } from '$lib/izazovi-klijent.js';
  import {
    dohvatiBrojZaZavrsniSazetak,
    dohvatiStanjeSanducica,
    potvrdiZavrsniSazetak,
  } from '$lib/stanje-sanducica.svelte.js';
  import {
    otkaziZvukoveOdbrojavanja,
    pustiAudio,
    zagrijKrajZvukove,
    zakaziZvukoveOdbrojavanja,
  } from '$lib/audio-manager.js';
  import {
    dijagnostikaAktivna,
    postaviKontekstAudioOdbrojavanja,
    zabiljeziKlijentskoOdbrojavanje,
  } from '$lib/dijagnostika-odbrojavanja.js';
  import { dohvatiPomakSataMs } from '$lib/klijentski-sat.js';
  import {
    izracunajLokalniPrijelazniTick,
    izracunajPrijelazniTick,
    kljucOdbrojavanjeTicka,
    novoSidroOdbrojavanja,
    smijePustitiOdbrojavanjeTick,
  } from '$lib/odbrojavanje-prikaz.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';
  import {
    brojIspalihBotova,
    greskaTutorialaIzKoda,
    ishodPomociTutoriala,
    pomocUspjelaUProzoru,
    jePrivremenoSkrivanjeStranice,
    korakZaAnalitiku,
    posaljiTutorialAnalitiku,
    uredjajTutoriala,
    zabiljeziKorakTutoriala,
  } from '$lib/tutorial-analitika.js';
  import { glasUkljucen, izgovoriRijec, zaustaviGovor } from '$lib/glasovni-manager.js';
  import { izvediLokalniRedSjedala } from '$lib/raspored-sjedala.js';
  import TutorialSpotlight from '$lib/komponente/TutorialSpotlight.svelte';
  import { odrediKorakTutoriala, tutorialRijecZakljucanaUUnosu } from '$lib/tutorial-vodic.js';
  import { prviVidljiviElement, vidljiviElementi } from '$lib/tutorial-spotlight.js';
  import { oznaciTutorialOdradenim } from '$lib/tutorial-stanje.js';
  import { oznaciKrajTutorialaZaLijevak } from '$lib/umami-sesija-igre.js';
  import { putanjaBotAvatara } from '$lib/bot-avatari.js';
  import NadimakBota from '$lib/komponente/NadimakBota.svelte';
  import {
    botDebugOtvoren,
    botDebugPretplacen,
    dodajBotDebugZapis,
    postaviBotDebugOtvoren,
    postaviBotDebugPretplacen,
    resetirajBotDebugZaPartiju,
  } from '$lib/bot-debug-store.svelte.js';
  import {
    pripremiZavrsniEkranPartije,
    ucitajBotDebugPanel,
    ucitajKonfeti,
    ucitajPanelPrijavaIgraca,
    ucitajPanelPrijavaRijeci,
    ucitajSRetryjem,
    ucitajZavrsneChunkove,
    type RezultatZavrsnogChunka,
  } from '$lib/dinamicni-ucitavac.js';
  import {
    oslobodiNavigacijuPartije,
    smijePrimijenitiUcitavanjePartije,
  } from '$lib/navigacija-partija.js';
  import {
    kriticniZavrsniChunkovi,
    odaberiZavrsneChunkove,
    type ZavrsniChunk,
  } from '$lib/odaberi-zavrsne-chunkove.js';
  import type { Component } from 'svelte';
  import {
    brojRacunalaIzTreningModa,
    profilIzNadimkaTreningBota,
    putanjaBrzeIgre,
    putanjaPonovneIgre,
    putanjaZagrijavanjaBotova,
  } from '$lib/igraj-rute.js';
  import {
    nazivSljedeceTezineTreninga,
    sljedecaTezinaTreninga,
    oznaciZavrseniTrening,
    tekstBonusaPobjedeTreninga,
  } from '$lib/trening-onboarding.js';
  import {
    oznaciLokalniDnevniCiljTreninga,
    zapamtiIgracIdZaAktivnuSesiju,
  } from '$lib/trening-dnevni-cilj.js';
  import { sastaviRijecUnosa } from '$lib/mobilni-unos-vrijednost.js';
  import { podijeliTrenutnuRijec } from '$lib/trenutna-rijec.js';
  import { postaviNamjeruUlaskaURed } from '$lib/namjera-ulaska-u-red.js';
  import { stvoriKontrolerSlanjaPoteza, TRAJANJE_CEKANJA_POTVRDE_MS } from '$lib/kontroler-slanja-poteza.js';
  import { trebaAutofokusPoteza } from '$lib/postavke-autofokus-poteza.js';
  import {
    igracAktivanZaNajavu,
    trebaPrikazatiNajavuPrvogIgraca,
    tekstNajavePrvogIgraca,
  } from '$lib/najava-prvog-igraca.js';
  import { otkljucajPozadinu, zakljucajPozadinu } from '$lib/zakljucaj-pozadinu.js';
  import {
    jeTehnickiGubitakFokusa,
    kljucAutofokusaPoteza,
    smijePokusatiAutofokus,
    stvoriAutofokusPoteza,
  } from '$lib/mobilni-fokus-autofokus.js';
  import {
    jeLegitimanOdabirFokusa,
    trebaVratitiFokusMobilnogUnosa,
    trebaVratitiFokusNakonVanjskogKlika,
  } from '$lib/mobilni-fokus-unosa.js';
  import {
    clickJeDuplikatPointera,
    smijeAktiviratiOtpustanjePointera,
    tockaJeUnutarPravokutnika,
    zapamtiAktivacijuPointera,
    type AktivacijePointera,
  } from '$lib/kaladont-tipkovnica.js';
  import {
    biljeziUlazakUMobilniFokus,
    dijagnostikaMobilnogFokusaAktivna,
    inicijalizirajDijagnostikuMobilnogFokusa,
    oznaciPotezCovjekaZavrsen,
    resetirajPrviPotezCovjekaZaPartiju,
    snimiLayoutMobilnogFokusa,
    zabiljeziMobilniFokus,
  } from '$lib/dijagnostika-mobilni-fokus.js';
  import { pokusajPljesakPobjede, trebaKonfetiRezultata } from '$lib/nagrade-efekti.js';
  import { izracunajFeedbackPrihvacenogPoteza } from '$lib/feedback-prihvacenog-poteza.js';
  import {
    izvuciIskoristeniOblikIzPoruke,
    krajPorukeIskoristenogOblika,
    uvodPorukeIskoristenogOblika,
  } from '$lib/iskoristena-rijec-poruka.js';
  import {
    istekToastaNagrade,
    nastaviToastNagradeNakonFokusa,
    nastaviToastNagradeNakonKriticne,
    pauzirajToastNagradeZaFokus,
    pauzirajToastNagradeZaKriticnu,
    postaviSpojeniToastNagrade,
    praznoStanjeToastaNagrade,
    prijaviFeedbackToastaNagrade,
    primijeniPotiskivanjeNaToastNagrade,
    skratiToastNagradeZaTipkanje,
    toastNagradeJeVidljiv,
    zatvoriToastNagrade,
    zabiljeziDogadajToastaBezPrikaza,
    type StanjeKontroleraToastaNagrade,
  } from '$lib/toast-nagrade-poteza.js';
  import { povuciZaZatvaranje } from '$lib/povuci-za-zatvaranje.js';
  import { vezaJeKriticna } from '$lib/prioritet-obavijesti.js';
  import {
    kljucToastaPobjede,
    korakRedaCekanjaToasta,
    kreditIzEliminacije,
    odluciPrikazEliminacija,
    procitajCekajuceToastove,
    procitajVidjeneToastoveNagrade,
    ukloniCekajuceToastove,
    zapamtiCekajuceToastove,
    spojiPobjeduSRedomCekanja,
    zapamtiVidjeniToastNagrade,
    type RedCekanjaToastaNagrade,
  } from '$lib/odluka-toastova-nagrade.js';
  import {
    invalidirajPotiskivanjeProlaznihEfekata,
    jePotiskivanjeProlaznihEfekata,
    napustiKontekstProlaznihEfekata,
    napustiNepotvrdjeniKontekstProlaznihEfekata,
    postaviPotiskivanjeProlaznihEfekata,
    smijePotvrditiKontekstProlaznihEfekata,
    trebaPotiskivanjeProlaznihEfekata,
    trebaPrikazatiPendingReakcije,
  } from '$lib/prolazni-efekti-gameplay.js';
  import { osobnaPorukaMrtvihSlova } from '$lib/osobna-eliminacija.js';
  import SoftFeedbackMrtvihSlova from '$lib/komponente/SoftFeedbackMrtvihSlova.svelte';
  import {
    smijePrikazatiSoftFeedbackMrtvihSlova,
    uzrocnaRijecOsobnihMrtvihSlova,
  } from '$lib/soft-feedback-mrtvih-slova.js';
  import { ucitajOstvarenost } from '$lib/ostvarenost-klijent.js';
  import ZavrsnoDostignuceKartica from '$lib/komponente/ZavrsnoDostignuceKartica.svelte';
  import { nadimakJeVecGost, prikazImenaIgraca } from '$lib/prikaz-imena.js';
  import { bonusPobjednickogNiza, filtrirajSadrzajToastaNagrade, grafemi, iskustvoPobjedeProtivBotova, nazivOznakeDuljine, nazivOznakeRijetkosti, nazivTezineBotaZaPrikaz, odgodaPrikazaRezultataMs, ODGODA_PRIKAZA_REZULTATA_MS, PORUKE, redakToastaPobjede, spojiSadrzajToastaNagrade, tekstZavrsnogSazetka, TRAJANJE_IZBORA_SUSTAVA_MS, trajanjeToastaNagrade, TUTORIAL_PRVI_POTEZ_PRIJEDLOZI, xpPobjedeIzStavki, zadnjaDva } from 'zajednicko';
  import type { SadrzajToastaNagrade } from 'zajednicko';
  import type { BotDebugZapis, BrzaPoruka, Eliminacija, KrajPartije, OdbijenPotez, OznakeNoveRijeci, PotvrdaNaredbePoteza, PrihvacenPotez, RundaOtvorena, StanjePartije } from 'zajednicko';
  import MobilniUnos from '$lib/komponente/MobilniUnos.svelte';
  import MobilnaGreskaPoteza from '$lib/komponente/MobilnaGreskaPoteza.svelte';
  import {
    PORUKA_NEUSPJELA_PRIJAVA,
    PORUKA_ZAHVALE_ODBIJENE,
    TEKST_PRIJAVI_ODBIJENU,
    natpisGumbaPrijaveOdbijene,
    normalizirajRijecPrijave,
    posaljiPrijavuOdbijeneRijeci,
    procitajPrijavljeneOdbijene,
    smijePrijavitiOdbijenuUzGresku,
    zapisiPrijavljeneOdbijene,
    type IshodPrijaveOdbijene,
  } from '$lib/prijava-odbijene-rijeci.js';
  import MobilnaTrenutnaRijec from '$lib/komponente/MobilnaTrenutnaRijec.svelte';
  import OdbrojavanjeObavijesti from '$lib/komponente/OdbrojavanjeObavijesti.svelte';
  import {
    azurirajZakljucaniBrojSjedala,
    mozePoslatiRijec,
    mozePredatiX,
    mozeUreditiUnos,
    odaberiMobilniGameplayLayout,
    sljedeciDraftRev,
    smijeOcistitiDraftPoAck,
    smijePotvrditiPredaju,
    stanjeMobilnogSklopa,
    odlukaDocka,
    trebaBumpDraftRev,
    type ZakljucaniBrojSjedala,
  } from '$lib/mobilni-gameplay.js';
  import { odlukaObradePotvrdeNaredbe } from '$lib/obrada-ishoda-naredbe.js';
  import {
    odlukaNakonPovratkaAplikacije,
    odlukaPrikazaMobilneGreske,
    smijeUklonitiTimeoutom,
    type MobilnaGreskaPotezaStanje,
  } from '$lib/mobilna-greska-poteza.js';
  import { ocistiCekajuciRequestSync } from '$lib/sinkronizacija-partije.js';
  import {
    normalizirajPendingOdrediste,
    odlukaBeforeNavigatePopstate,
    odlukaPopstateIgre,
    putanjaPendingOdredista,
    trebaPotvrduNapustanjaNavigacije,
    trebaZatvoritiDijalogNapustanja,
    trebaZatvoritiDijalogPredaje,
    type PendingOdrediste,
  } from '$lib/mobilni-navigacija.js';
  import {
    pretplatiMobilniViewport,
    primijeniMobilniViewportCss,
    type MobilniViewportSnimka,
  } from '$lib/mobilni-viewport.js';
  import {
    mobilniDijalogTrap,
    primijeniDijalogViewport,
  } from '$lib/mobilni-dijalog.js';
  import type { PutanjaNaredbePoteza } from '$lib/kontroler-slanja-poteza.js';

  const stanje = dohvatiStanjeIgre();
  const stanjeVeze = dohvatiStanjeVeze();
  const stanjeSanducica = dohvatiStanjeSanducica();
  const partijaId = $derived($page.params.id);
  let brojSanducicSazetka = $state(0);
  let zavrsniSazetakPotvrden = $state(false);

  let unosNastavkaRijeci = $state('');
  /** Monotona revizija drafta tijekom životnog ciklusa rute (#222 C04). */
  let draftRev = $state(0);
  /** null = SSR / još nije poznat breakpoint; true = potvrđeni mobilni path (#222 C02). */
  let potvrdenMobilni = $state<boolean | null>(null);
  /** Trajni fokus custom unosa. Desktop i dalje ide kroz autofokus poteza. */
  let napustanjeMobilnogFokusa = false;
  let mobilniFokusUhvacen = false;
  let vracamFokusMobilnogUnosa = false;
  let xPointerId: number | null = null;
  let aktivacijaXa: AktivacijePointera = {};
  let mobilniUlazniFokusZaInput: HTMLInputElement | null = null;
  let zakljucaniBrojSjedala = $state<ZakljucaniBrojSjedala | null>(null);
  let draftOciscenZaRequestId = $state<string | null>(null);
  let predajaStamp = $state<{
    partijaId: string;
    turnToken: string;
    putanja: PutanjaNaredbePoteza;
  } | null>(null);
  let neZnamDijalog = $state(false);
  /** Prvi click koji je otvorio dijalog ne smije odmah pogoditi overlay. */
  let dijalogIgnoriraKlikDo = 0;
  let napustiDijalog = $state(false);
  /** In-app odredište nakon potvrđenog napuštanja; Back → '/'. */
  let pendingOdrediste = $state<PendingOdrediste | null>(null);
  /** Jednokratni bypass after confirm — ne otvaraj dijalog ponovo. */
  let potvrdenaNavigacijaUTijeku = $state(false);
  /** Host mobilne gameplay zone s vlastitim scrollom i VisualViewport geometrijom. */
  let mobilniGameplayHost = $state<HTMLElement | null>(null);
  /** Visina tipkovnice, da donji blok ne skoči kad tipkovnica nestane. */
  let visinaMobilnogDocka = $state(0);
  /** Zadnja VV snimka s hosta — dijalozi dijele istu geometriju (bez pratiMobilniUnos). */
  let zadnjaMobilniViewportSnimka = $state<MobilniViewportSnimka | null>(null);
  let dijalogOverlayEl = $state<HTMLElement | null>(null);
  let slanjeUTijeku = $state(false);
  let porukaCekanjaPotvrde = $state<string | null>(null);
  let mobilnaGreska = $state<MobilnaGreskaPotezaStanje | null>(null);
  let mobilnaGreskaSadaMs = $state(Date.now());
  /** Epoha progress animacije — nova greška ili povratak iz pozadine. */
  let mobilnaGreskaProgressKljuc = $state(0);
  let mobilnaGreskaTimeout: ReturnType<typeof setTimeout> | null = null;
  // Interni timeout isključen — koristi se socket.timeout ACK (#142 B).
  const kontrolerSlanja = stvoriKontrolerSlanjaPoteza({
    trajanjeCekanjaMs: 0,
    naPromjenu: () => {
      slanjeUTijeku = kontrolerSlanja.slanjeUTijeku();
      porukaCekanjaPotvrde = kontrolerSlanja.porukaStatusa();
      const akt = kontrolerSlanja.dohvatiAktivni();
      if (akt?.status === 'nepoznat_ishod') {
        kontrolerSlanja.oznaciSinkronizaciju(akt.requestId);
        const requestId = akt.requestId;
        const partijaIdZahtjeva = akt.partijaId;
        const originalniToken = akt.turnToken;
        zatraziSinkronizacijuPartije({
          requestId,
          aktivniTurnToken: originalniToken,
          naPotvrdu: (potvrda) => obradiPotvrduNaredbe(potvrda),
          // Oslobodi blokadu + arhiviraj kontekst — ne briši A kad je B već aktivan.
          naOcistiNaredbu: () =>
            kontrolerSlanja.oslobodiBlokaduZadrziKontekst({
              partijaId: partijaIdZahtjeva,
              requestId,
            }),
          josTrebaRequest: () => {
            const a = kontrolerSlanja.dohvatiAktivni();
            return Boolean(a && a.requestId === requestId && kontrolerSlanja.trebaRequestSync());
          },
        });
      }
    },
  });

  function bumpDraftRev() {
    draftRev = sljedeciDraftRev(draftRev);
  }

  function postaviNastavakRijeci(nova: string) {
    if (trebaBumpDraftRev({ staraVrijednost: unosNastavkaRijeci, novaVrijednost: nova })) {
      bumpDraftRev();
    }
    unosNastavkaRijeci = nova;
  }

  function sakrijMobilnuGresku() {
    if (mobilnaGreskaTimeout !== null) {
      clearTimeout(mobilnaGreskaTimeout);
      mobilnaGreskaTimeout = null;
    }
    mobilnaGreska = null;
  }

  function prikaziMobilnuGresku(ulaz: {
    requestId: string;
    partijaId: string;
    turnToken: string;
    kod: string;
    tekst: string;
  }) {
    const sada = Date.now();
    mobilnaGreskaSadaMs = sada;
    const odluka = odlukaPrikazaMobilneGreske({
      trenutna: mobilnaGreska,
      nova: ulaz,
      sadaMs: sada,
    });
    if (!odluka.resetTimer || !odluka.stanje) return;
    if (mobilnaGreskaTimeout !== null) clearTimeout(mobilnaGreskaTimeout);
    mobilnaGreska = odluka.stanje;
    mobilnaGreskaProgressKljuc = odluka.stanje.startedAt;
    porukaNeuspjelaPrijava = null;
    const requestId = odluka.stanje.requestId;
    const delay = Math.max(0, odluka.stanje.expiresAt - sada);
    mobilnaGreskaTimeout = setTimeout(() => {
      mobilnaGreskaTimeout = null;
      if (
        smijeUklonitiTimeoutom({
          trenutna: mobilnaGreska,
          timeoutRequestId: requestId,
        })
      ) {
        mobilnaGreska = null;
      }
    }, delay);
  }

  function obradiPotvrduNaredbe(potvrda: PotvrdaNaredbePoteza) {
    const zahtjev = kontrolerSlanja.dohvatiZahtjevZaPotvrdu(potvrda);
    const arhiviraniIshod = kontrolerSlanja.potvrdaJeZaArhivu(potvrda);
    const odluka = odlukaObradePotvrdeNaredbe({
      potvrda,
      zahtjev,
      aktualnaPartijaId: stanje.partijaId,
      aktualniTurnToken: stanje.turnToken,
      aktualniDraftRev: draftRev,
      trenutnaNormaliziranaRijec: normalizirajRijecPoteza(unosNastavkaRijeci),
      potvrdenMobilni: potvrdenMobilni === true,
      prefiksRijeci,
      lokalniNaPotezu: jeNaPotezu,
      terminalnoStanje: gameplayZavrsen || Boolean(stanje.ponistenaPoruka) || jePocetniPrijelaz,
      arhiviraniIshod,
    });
    if (!odluka.prihvati) return;

    if (odluka.razrijesiTransport) {
      kontrolerSlanja.primijeniPotvrdu(potvrda);
      if (arhiviraniIshod) {
        kontrolerSlanja.ocistiArhiviraniKontekst(potvrda.requestId);
      }
    }

    if (jeTutorial && zahtjev?.vrsta === 'rijec' && potvrda.ishod === 'odbijen') {
      tutorialNevaljani += 1;
      zabiljeziUmamiDogadjaj('tutorial-rijec', {
        valjana: 'ne',
        prva: tutorialPrvaRijecMs ? 'ne' : 'da',
        opasna: stanje.tutorialPrilikaRijec ? 'da' : 'ne',
        vrijeme_ms: String(tutorialSlanjeMs ? Date.now() - tutorialSlanjeMs : 0),
        pokusaj: String(tutorialPokusajRijeci),
        greska: greskaTutorialaIzKoda(potvrda.kod),
      });
    } else if (jeTutorial && zahtjev?.vrsta === 'rijec' && potvrda.ishod === 'prihvacen') {
      const prva = tutorialPrvaRijecMs == null;
      if (prva) tutorialPrvaRijecMs = Date.now();
      zabiljeziUmamiDogadjaj('tutorial-rijec', {
        valjana: 'da',
        prva: prva ? 'da' : 'ne',
        opasna: Boolean(stanje.tutorialPrilikaRijec) || tutorialPomocCekaIshod ? 'da' : 'ne',
        vrijeme_ms: String(tutorialSlanjeMs ? Date.now() - tutorialSlanjeMs : 0),
        pokusaj: String(tutorialPokusajRijeci),
      });
      if (tutorialPomocCekaIshod) oznaciPomocnuRijecOdigranom();
    }
    if (odluka.evidentirajOdbijenu && odluka.rijecZaEvidenciju) {
      dodajOdbijenuRijec(odluka.rijecZaEvidenciju);
      if (jeIzazov) odbijenaRijecZaIzazov = odluka.rijecZaEvidenciju;
    }

    if (odluka.stickyKod === 'ne_postoji' && odluka.stickyRijec) {
      prikaziGreskuRijecNePostoji(odluka.stickyRijec);
    } else if (odluka.stickyKod === 'iskoristena' && odluka.stickyRijec) {
      prikaziGreskuRijecIskoristena(odluka.stickyRijec, odluka.iskoristeniOblik);
    } else if (odluka.desktopJezičnaObrada && zahtjev?.rijec && potvrda.ishod === 'odbijen') {
      const kod = potvrda.kod;
      const poruka = potvrda.poruka;
      const odbijenaRijec =
        kod === 'RIJEC_NE_POSTOJI' || kod === 'RIJEC_ISKORISTENA' || kod === 'VLASTITO_IME'
          ? zahtjev.rijec
          : null;
      if (kod === 'RIJEC_NE_POSTOJI') {
        if (odbijenaRijec) prikaziGreskuRijecNePostoji(odbijenaRijec);
      } else if (kod === 'RIJEC_ISKORISTENA') {
        const oblik = izvuciIskoristeniOblikIzPoruke(poruka);
        if (odbijenaRijec) prikaziGreskuRijecIskoristena(odbijenaRijec, oblik);
      } else {
        prikaziGreskuPoteza(poruka, kod === 'VLASTITO_IME' ? odbijenaRijec : null);
        if (kod === 'TUTORIAL_PRILIKA') prefillajTutorialPriliku();
        if (kod === 'TUTORIAL_PRVI_POTEZ') tutorialPredajaBlokada = true;
      }
    } else if (odluka.desktopTehnickaPoruka) {
      prikaziGreskuPoteza(odluka.desktopTehnickaPoruka);
    }

    if (
      !arhiviraniIshod &&
      (odluka.ocistiDraft ||
        smijeOcistitiDraftPoAck({
          ishod: potvrda.ishod,
          potvrdaRequestId: potvrda.requestId,
          zahtjevRequestId: zahtjev?.requestId,
          zahtjevDraftRev: zahtjev?.draftRev,
          aktualniDraftRev: draftRev,
          draftOciscenZaRequestId,
          aktualnaPartijaId: stanje.partijaId,
          zahtjevPartijaId: zahtjev?.partijaId,
        }))
    ) {
      postaviNastavakRijeci('');
      draftOciscenZaRequestId = potvrda.requestId;
      bumpDraftRev();
    }

    if (odluka.prikaziMobilniPopup && odluka.popupTekst && odluka.popupKod && zahtjev) {
      prikaziMobilnuGresku({
        requestId: potvrda.requestId,
        partijaId: zahtjev.partijaId,
        turnToken: zahtjev.turnToken,
        kod: odluka.popupKod,
        tekst: odluka.popupTekst,
      });
    } else if (
      potvrda.ishod === 'odbijen' &&
      odluka.mobilniTehnickaPoruka &&
      zahtjev
    ) {
      prikaziMobilnuGresku({
        requestId: potvrda.requestId,
        partijaId: zahtjev.partijaId,
        turnToken: zahtjev.turnToken,
        kod: potvrda.kod,
        tekst: odluka.mobilniTehnickaPoruka,
      });
    }

    if (potvrda.ishod === 'ignoriran') {
      porukaCekanjaPotvrde = null;
    }
  }
  let odbijeneRijeci = $state<string[]>([]);
  let lokalniPoteziZaPrijavu = $state<{ id: number; rijec: string | null; igracId: string | null; vrsta: string; redniBroj: number; trazenaSlova: string | null; vrijeme: string }[]>([]);
  let poteziZaDijeljenje = $state<{ igracId: string | null; rijec: string | null; kljuc: string }[]>([]);
  let poteziZaDijeljenjePotpuni = $state(false);
  let lokalniKljucDijeljenja = 0;
  let brojMojihRijeciZaDijeljenje = $state<number | null>(null);
  let prijavljeneOdbijeneRijeci = $state<Set<string>>(new Set());
  let prijavaOdbijeneUTijeku = $state<Set<string>>(new Set());
  let brojPrijavaDodavanje = $state(0);
  let porukaNeuspjelaPrijava = $state<string | null>(null);
  let limitDodavanjeDosegnut = $state(false);
  let prijavljeniIgraci = $state<Set<string>>(new Set());
  let prijavaIgracaUTijeku = $state<Set<string>>(new Set());
  const TRAJANJE_ODBIJANJA_GUMBA_MS = 2_000;
  let izbornikPrijaveIgracaId = $state<string | null>(null);
  let porukaPoteza = $state<string | null>(null);
  /**
   * RIJEC_NE_POSTOJI: zapamti odbijenu normaliziranu riječ.
   * Greška se prikazuje dok je trenutni unos isti; ponovno slanje iste riječi je blokirano.
   */
  let odbijenaNepostojecaRijec = $state<string | null>(null);
  let iskoristenaRijec = $state<string | null>(null);
  /** Prethodno odigrani oblik iz serverske poruke; samo desktop poruka iznad unosa. */
  let iskoristeniOblik = $state<string | null>(null);
  const uvodPorukeOblika = uvodPorukeIskoristenogOblika;
  const krajPorukeOblika = krajPorukeIskoristenogOblika;
  let vlastitoImeRijec = $state<string | null>(null);
  /** True dok forma ima klasu mobilni-potez (pratiMobilniUnos). */
  let uMobilnomFokusu = $state(false);
  /** Zadrži odbijenu riječ za sažetak Izazova (nevaljana_rijec). */
  let odbijenaRijecZaIzazov = $state<string | null>(null);
  let brojGreskeUnosa = $state(0);
  let posaljiOdbijen = $state(false);
  let odbijanjeGumbaTimeout: ReturnType<typeof setTimeout> | null = null;
  let potezi = $state<{ id: number; rijec: string | null; igracId: string | null; vrsta: string; redniBroj: number; trazenaSlova: string | null; vrijeme: string }[]>([]);
  let imaJosPoteza = $state(false);
  let cursorPoteza = $state<string | null>(null);
  let cursorPotezaPrijava = $state<string | null>(null);
  let imaJosPotezaPrijava = $state(false);
  let ucitavanjePotezaPrijava = $state(false);
  let obecanjePotezaPrijava: Promise<void> | null = null;
  let ucitaniPoteziZaDijeljenjePartijaId = $state<string | null>(null);
  let ucitavanjeDijeljenjaPartijaId = $state<string | null>(null);
  let ucitavanjeDijeljenjaZahtjev = 0;
  let greskaPotezaPrijava = $state<string | null>(null);
  let ostvarenostZavrsetka = $state<Record<string, number | null>>({});
  let ucitavanjePovijesti = $state(false);
  let greskaPovijesti = $state<string | null>(null);
  $effect(() => {
    const stavke = stanje.kraj?.novaDostignuca ?? [];
    if (stavke.length === 0) {
      ostvarenostZavrsetka = {};
      return;
    }
    let otkazano = false;
    void ucitajOstvarenost(stavke.map((dostignuce) => ({ id: dostignuce.id, razina: dostignuce.novaRazina }))).then((mapa) => {
      if (!otkazano) ostvarenostZavrsetka = mapa;
    });
    return () => {
      otkazano = true;
    };
  });
  let prikazanaRijec = $state<{ id: number; rijec: string | null; igracId: string | null; vrsta: string; redniBroj: number; trazenaSlova: string | null; vrijeme: string } | null>(null);
  let prethodnaRijecStola = $state<string | null>(null);
  let prethodnoIzgovorenaRijec: { id: number; rijec: string } | null = null;
  let prikaziRezultate = $state(false);
  /** #189: toast iz autoritativnog potez:prihvacen (dogadajId, bez coalesce). */
  let toastNagrade = $state<StanjeKontroleraToastaNagrade>(praznoStanjeToastaNagrade());
  let toastNagradeTimer: ReturnType<typeof setTimeout> | null = null;
  /** Dedup toasta riječi po dogadajId tijekom cijele partije (i nakon isteka 5 s). */
  let vidjeniDogadajiToastaNagrade = new Set<string>();
  /** Dedup eliminacije i pobjede; preživljava reload preko sessionStorage. */
  let vidjeniTrajniToastovi = new Set<string>();
  let redCekanjaToasta = $state<RedCekanjaToastaNagrade | null>(null);
  let prethodnaPartijaToastaNagrade: string | null | undefined;
  let prethodniMobilniFokusZaToast = false;
  /** Prva snimka partije ne smije ponoviti toast za kredit koji je već u stanju. */
  let baziranoZaPartiju: string | null = null;
  /** Pobjeda se toasti samo ako smo ovu partiju vidjeli uživo, ne otvaranjem gotovog rezultata. */
  let pobjedaToastDozvoljen = false;
  const jeTrening = $derived(stanje.kontekst === 'trening' || stanje.kraj?.kontekst === 'trening');
  $effect(() => {
    if (!jeTrening || !stanje.kraj) return;
    oznaciZavrseniTrening(typeof localStorage === 'undefined' ? null : localStorage);
    if (stanje.kraj.dnevniCiljTreninga?.ispunjen) {
      const pohrana = typeof localStorage === 'undefined' ? null : localStorage;
      zapamtiIgracIdZaAktivnuSesiju(
        pohrana,
        typeof localStorage === 'undefined' ? null : dohvatiAuthToken(),
        stanje.mojIgracId,
      );
      oznaciLokalniDnevniCiljTreninga(
        pohrana,
        stanje.mojIgracId,
      );
    }
  });
  const jeTutorial = $derived(stanje.kontekst === 'tutorial' || stanje.kraj?.kontekst === 'tutorial');
  $effect(() => {
    if (!stanje.kraj || jeTutorial) return;
    zabiljeziZavrsenuStvarnuIgru({
      igracId: stanje.mojIgracId,
      partijaId: stanje.partijaId ?? stanje.kraj.partijaId,
      kontekst: stanje.kraj.kontekst ?? stanje.kontekst,
    });
  });
  const prikaziGostRegistracijuNaZavrsetku = $derived(
    prikaziRegistracijuNaZavrsetku({
      jeGost: !jeRegistriranKorisnik(),
      jePrivatna: Boolean(stanje.kraj?.jePrivatna || stanje.jePrivatna),
      jeTrening,
      jeTutorial,
      odigraneJavne: stanje.kraj?.mojDnk?.odigrano,
    }),
  );
  const jeIzazov = $derived(stanje.kontekst === 'izazov' || stanje.kraj?.kontekst === 'izazov');
  let tutorialRazumioAvatar = $state(false);
  let tutorialRazumioUnos = $state(false);
  let tutorialRazumioPredaju = $state(false);
  let tutorialRazumioIspadanje = $state(false);
  let tutorialPredajaBlokada = $state(false);
  const tutorialZadrzanaRijec = $derived.by(() => {
    const izPauze = tutorialRijecZakljucanaUUnosu({
      kontekst: stanje.kontekst,
      pauza: stanje.tutorialPauza,
      zadnjaRijec: stanje.zadnjaRijec,
      zadnjaRijecIgracId: stanje.zadnjaRijecIgracId,
      mojIgracId: stanje.mojIgracId,
    });
    if (izPauze) return izPauze;
    // Nakon Razumijem pauza padne prije eliminacije; ne prikaži mrtvi nastavak u međuvremenu.
    if (
      jeTutorial
      && tutorialRazumioIspadanje
      && stanje.tutorialPauza == null
      && stanje.zadnjaRijec
      && stanje.zadnjaRijecIgracId === stanje.mojIgracId
      && stanje.eliminacije.length === 0
      && !stanje.sustavBiraRijec
    ) {
      return stanje.zadnjaRijec;
    }
    return null;
  });
  let tutorialZadnjiKorak = $state<string | null>(null);
  let tutorialKorakPocetakMs = 0;
  let tutorialPocetakMs = 0;
  let tutorialPokusajRijeci = 0;
  let tutorialSlanjeMs = 0;
  let tutorialPrvaRijecMs: number | null = null;
  let tutorialNevaljani = 0;
  let tutorialOdustajanjePoslano = false;
  let tutorialPomocCekaIshod = false;
  let tutorialPomocBotoviPrije = 0;
  let tutorialPomocRijecOdigrana = false;
  let tutorialPomocBrojPrijeRijeci: number | null = null;
  let tutorialPomocUspjehZapamcen = false;
  let tutorialZadnjiAnalitickiKorak: string | null = null;
  const tutorialKorak = $derived(odrediKorakTutoriala({
    kontekst: stanje.kontekst ?? stanje.kraj?.kontekst,
    pauza: stanje.tutorialPauza,
    eliminacijaVidljiva: Boolean(stanje.eliminacije.length),
    partijaZavrsena: Boolean(
      (stanje.kraj?.plasmani?.length ?? 0) > 0
      || (stanje.zavrsniPrijelaz?.plasmani?.length ?? 0) > 0,
    ),
    razumioAvatar: tutorialRazumioAvatar,
    razumioUnos: tutorialRazumioUnos,
    razumioPredaju: tutorialRazumioPredaju,
    razumioIspadanje: tutorialRazumioIspadanje,
  }));
  const tutorialIgracPobijedio = $derived.by(() => {
    const plasmani = stanje.kraj?.plasmani ?? stanje.zavrsniPrijelaz?.plasmani ?? [];
    const pobjednikId = plasmani.find((igrac) => igrac.plasman === 1)?.igracId;
    return Boolean(pobjednikId && stanje.mojIgracId && pobjednikId === stanje.mojIgracId);
  });
  const tutorialTekst = $derived.by(() => {
    if (tutorialKorak === 'avatar') return PORUKE.tutorialAvatar;
    if (tutorialKorak === 'unos') {
      return typeof window !== 'undefined' && window.matchMedia('(max-width: 800px)').matches
        ? PORUKE.tutorialUnosMobitel
        : PORUKE.tutorialUnosDesktop;
    }
    if (tutorialKorak === 'predaja') return PORUKE.tutorialPredaja;
    if (tutorialKorak === 'cestitka') return PORUKE.tutorialCestitka;
    if (tutorialKorak === 'prilika') {
      return PORUKE.tutorialPrilika(stanje.zadnjaRijec ?? '', stanje.tutorialPrilikaRijec ?? '');
    }
    if (tutorialKorak === 'ispadanje') return PORUKE.tutorialIspadanje;
    if (tutorialKorak === 'zavrsetak') {
      return tutorialIgracPobijedio ? PORUKE.tutorialZavrsetakPobjeda : PORUKE.tutorialZavrsetakKraj;
    }
    return '';
  });
  function tutorialCiljevi(): HTMLElement[] {
    if (typeof document === 'undefined') return [];
    if (tutorialKorak === 'avatar') {
      const id = stanje.mojIgracId;
      if (!id) return [];
      const avatar = prviVidljiviElement(document, `[data-igrac-id="${CSS.escape(id)}"]`);
      return avatar ? [avatar] : [];
    }
    if (tutorialKorak === 'unos') {
      const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1000px)').matches;
      if (desktop) {
        return vidljiviElementi(document, ['.stol-trazena__rijec', '.unos-rijeci', '.potez-gumbi']);
      }
      return vidljiviElementi(document, [
        '[data-testid="mobilna-trenutna-rijec"]',
        '.mobilni-unos-red',
        '[data-testid="tipka-enter"]',
      ]);
    }
    if (tutorialKorak === 'predaja') {
      const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1000px)').matches;
      const gumb = prviVidljiviElement(document, desktop ? '.ne-znam-gumb' : '.napusti-igru');
      return gumb ? [gumb] : [];
    }
    return [];
  }
  function tutorialStrelicaCilj(): HTMLElement | null {
    if (typeof document === 'undefined') return null;
    if (tutorialKorak === 'unos') {
      const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1000px)').matches;
      return prviVidljiviElement(document, desktop ? '.posalji-gumb' : '[data-testid="tipka-enter"]');
    }
    if (tutorialKorak === 'predaja') {
      const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1000px)').matches;
      return prviVidljiviElement(document, desktop ? '.ne-znam-gumb' : '.napusti-igru');
    }
    return null;
  }
  function tutorialJosNijeOdigraoPrvuRijec(): boolean {
    return jeTutorial && stanje.brojIskoristenih < 2;
  }
  function nastavakTutorialPrilike(rijec: string, prefiks: string): string {
    const puna = grafemi(rijec.normalize('NFC').toLocaleLowerCase('hr-HR'));
    const pref = grafemi(prefiks.normalize('NFC').toLocaleLowerCase('hr-HR'));
    if (pref.length > 0 && pref.every((grafem, indeks) => puna[indeks] === grafem)) {
      return puna.slice(pref.length).join('');
    }
    return rijec;
  }
  function prefillajTutorialPriliku() {
    const rijec = stanje.tutorialPrilikaRijec;
    if (!rijec) return;
    postaviNastavakRijeci(nastavakTutorialPrilike(rijec, prefiksRijeci));
  }
  function tutorialRazumijem() {
    if (tutorialKorak === 'avatar') {
      tutorialRazumioAvatar = true;
      return;
    }
    if (tutorialKorak === 'unos') {
      tutorialRazumioUnos = true;
      return;
    }
    if (tutorialKorak === 'predaja') tutorialRazumioPredaju = true;
    if (tutorialKorak === 'ispadanje') tutorialRazumioIspadanje = true;
    if (tutorialKorak === 'zavrsetak') {
      if (typeof localStorage !== 'undefined') oznaciTutorialOdradenim(localStorage);
      zabiljeziUmamiDogadjaj('tutorial-nakon', { akcija: 'see_modes' });
      if (partijaId) {
        posaljiTutorialAnalitiku({
          partijaId,
          zadnjiKorak: 'see_modes',
          korak: 'see_modes',
          akcija: 'viewed',
          uredjaj: uredjajTutoriala(),
        });
      }
      napustiNakonZavrsetkaNaNaslovnu();
      return;
    }
    const prilika = tutorialKorak === 'prilika';
    if (prilika) {
      tutorialPomocCekaIshod = true;
      tutorialPomocBotoviPrije = brojIspalihBotova(stanje.eliminacije, stanje.sjedala);
      tutorialPomocRijecOdigrana = false;
      tutorialPomocUspjehZapamcen = false;
      tutorialPomocBrojPrijeRijeci = stanje.brojIskoristenih;
      if (partijaId) posaljiTutorialAnalitiku({ partijaId, pomocKoristena: true, uredjaj: uredjajTutoriala() });
    }
    dohvatiSocket()?.emit('tutorial:nastavi', {});
    if (prilika) queueMicrotask(() => prefillajTutorialPriliku());
  }
  function trajanjeTutorialaSec(): number {
    if (!tutorialPocetakMs) return 0;
    return Math.max(0, Math.round((Date.now() - tutorialPocetakMs) / 1000));
  }
  function oznaciPomocnuRijecOdigranom(): void {
    if (!tutorialPomocCekaIshod) return;
    tutorialPomocRijecOdigrana = true;
    posaljiIshodPomociTutorialaAkoTreba();
  }
  function posaljiIshodPomociTutorialaAkoTreba(tutorialZavrsen = false): void {
    if (!tutorialPomocCekaIshod) return;
    const botoviSada = brojIspalihBotova(stanje.eliminacije, stanje.sjedala);
    if (pomocUspjelaUProzoru({
      botoviPrije: tutorialPomocBotoviPrije,
      botoviSada,
      rijecOdigrana: tutorialPomocRijecOdigrana,
      brojIskoristenihPrijeRijeci: tutorialPomocBrojPrijeRijeci,
      brojIskoristenihSada: stanje.brojIskoristenih,
    })) {
      tutorialPomocUspjehZapamcen = true;
    }
    const ishod = ishodPomociTutoriala({
      botoviPrije: tutorialPomocBotoviPrije,
      botoviSada,
      rijecOdigrana: tutorialPomocRijecOdigrana,
      brojIskoristenihPrijeRijeci: tutorialPomocBrojPrijeRijeci,
      brojIskoristenihSada: stanje.brojIskoristenih,
      tutorialZavrsen,
      uspjehZapamcen: tutorialPomocUspjehZapamcen,
    });
    if (!ishod) return;
    zabiljeziUmamiDogadjaj('tutorial-pomoc', { izbacio_bota: ishod });
    tutorialPomocCekaIshod = false;
  }
  function posaljiOdustajanjeTutoriala(pagehide?: PageTransitionEvent): void {
    if (pagehide && jePrivremenoSkrivanjeStranice({ persisted: pagehide.persisted })) return;
    if (!jeTutorial || stanje.kraj || tutorialOdustajanjePoslano) return;
    if (tutorialKorak === 'zavrsetak') return;
    const korak = tutorialZadnjiAnalitickiKorak ?? korakZaAnalitiku(tutorialZadnjiKorak);
    if (!korak || korak === 'game_end' || korak === 'see_modes') return;
    posaljiIshodPomociTutorialaAkoTreba(true);
    tutorialOdustajanjePoslano = true;
    zabiljeziUmamiDogadjaj('tutorial-odustao', {
      korak,
      vrijeme_sec: String(trajanjeTutorialaSec()),
      potezi: String(Math.max(0, tutorialPokusajRijeci - tutorialNevaljani)),
      uredjaj: uredjajTutoriala(),
    });
    if (partijaId) {
      posaljiTutorialAnalitiku({
        partijaId,
        odustao: true,
        zadnjiKorak: korak,
        trajanjeSec: trajanjeTutorialaSec(),
        poteziIgraca: Math.max(0, tutorialPokusajRijeci - tutorialNevaljani),
        uredjaj: uredjajTutoriala(),
      }, { keepalive: true });
    }
  }
  $effect(() => {
    if (!jeTutorial) return;
    if (!tutorialPocetakMs) tutorialPocetakMs = Date.now();
    const analiticki = korakZaAnalitiku(tutorialKorak);
    if (analiticki === tutorialZadnjiAnalitickiKorak) return;
    const sada = Date.now();
    if (tutorialZadnjiAnalitickiKorak) {
      zabiljeziKorakTutoriala({
        korak: tutorialZadnjiAnalitickiKorak,
        akcija: 'completed',
        trajanjeSec: tutorialKorakPocetakMs ? (sada - tutorialKorakPocetakMs) / 1000 : 0,
        partijaId,
      });
    }
    tutorialZadnjiAnalitickiKorak = analiticki;
    tutorialKorakPocetakMs = sada;
    tutorialZadnjiKorak = tutorialKorak ?? analiticki;
    zabiljeziKorakTutoriala({
      korak: analiticki,
      akcija: 'viewed',
      trajanjeSec: 0,
      partijaId,
    });
    if (tutorialKorak === 'zavrsetak') {
      if (typeof localStorage !== 'undefined') oznaciTutorialOdradenim(localStorage);
      oznaciKrajTutorialaZaLijevak();
      const predaja = stanje.eliminacije.some((e) => e.igracId === stanje.mojIgracId && e.razlog === 'ne_znam');
      zabiljeziUmamiDogadjaj('tutorial-zavrsen', {
        ishod: tutorialIgracPobijedio ? 'win' : predaja ? 'surrender' : 'loss',
        potezi: String(Math.max(0, tutorialPokusajRijeci - tutorialNevaljani)),
        ukupno_poteza: String(stanje.brojIskoristenih),
        trajanje_sec: String(trajanjeTutorialaSec()),
        botovi: String(stanje.eliminacije.filter((e) => e.igracId !== stanje.mojIgracId).length),
        nevaljani: String(tutorialNevaljani),
        prva_rijec_sec: tutorialPrvaRijecMs && tutorialPocetakMs
          ? String(Math.max(0, Math.round((tutorialPrvaRijecMs - tutorialPocetakMs) / 1000)))
          : '',
        uredjaj: uredjajTutoriala(),
      });
      posaljiIshodPomociTutorialaAkoTreba(true);
      if (tutorialIgracPobijedio && partijaId) {
        pokusajPljesakPobjede(partijaId, stanje.mojIgracId, stanje.mojIgracId);
        if (trebaKonfetiRezultata(partijaId)) prikaziKonfetiRezultata = true;
      }
    }
  });
  const jeJavna = $derived(stanje.kontekst === 'javna' || stanje.kraj?.kontekst === 'javna');
  const izazovChallengeId = $derived(stanje.izazovChallengeId ?? procitajZadnjiChallengeId());
  /** Zadrži istu težinu pri „Odigraj još jedan trening” (Bugbot PR02). */
  const treningProfileId = $derived((() => {
    const izPlasmana = (stanje.kraj?.plasmani ?? [])
      .filter((p) => p.jeBot)
      .map((p) => profilIzNadimkaTreningBota(p.nadimak))
      .find((id) => id != null);
    if (izPlasmana) return izPlasmana;
    return stanje.sjedala
      .filter((s) => s.jeBot)
      .map((s) => profilIzNadimkaTreningBota(s.nadimak))
      .find((id) => id != null) ?? null;
  })());
  const treningPobjeda = $derived(
    Boolean(
      stanje.kraj?.plasmani.some(
        (igrac) => igrac.igracId === stanje.mojIgracId && igrac.plasman === 1,
      ),
    ),
  );
  const treningBrojBotova = $derived(
    brojRacunalaIzTreningModa(stanje.kraj?.mod ?? stanje.mod),
  );
  const treningSljedecaTezina = $derived(
    treningPobjeda && treningProfileId ? sljedecaTezinaTreninga(treningProfileId) : null,
  );
  const treningBonusXp = $derived(
    treningProfileId ? iskustvoPobjedeProtivBotova(treningProfileId, treningBrojBotova) : 0,
  );
  function slikaSjedala(igracId: string, nadimak: string, jeBot = false): string | null {
    return putanjaBotAvatara({ jeBot, nadimak, igracId });
  }
  function statusSjedala(sjedalo: { jeBot?: boolean; jeGost?: boolean; rang: string | null; razina: number }): string | null {
    // U čekaonici/partiji nema bedža „Bot”; status Bot ide samo na završni poredak.
    if (sjedalo.jeBot) return null;
    // Gost: avatar već nosi natpis „Gost”, pa status ispod ne ponavlja isto.
    if (sjedalo.jeGost) return null;
    return `${sjedalo.rang ?? 'Piskaralo'} | LVL ${sjedalo.razina}`;
  }
  let sekundeDoRezultata = $state(Math.ceil(ODGODA_PRIKAZA_REZULTATA_MS / 1_000));
  let rezervniRokRezultataMs: number | null = null;
  type VrstaReakcije = BrzaPoruka | 'tuzan';
  let reakcije = $state<{ id: number; igracId: string; poruka: VrstaReakcije }[]>([]);
  let sljedeciIdReakcije = 0;
  let jeOtvorenIzbornikReakcija = $state(false);
  let reakcijeOnemogucene = $state(false);
  let reakcijeCooldownTimeoutId: ReturnType<typeof setTimeout> | null = null;
  const reakcijeBubbleTimeoutIds = new Set<ReturnType<typeof setTimeout>>();
  let otvorenaKolekcijaKategorija = $state<string | null>(null);
  let vlastitoSjedaloGumb: HTMLButtonElement | null = $state(null);
  let gumbiReakcija: HTMLButtonElement[] = $state([]);
  let izbornikReakcija: HTMLDivElement | null = $state(null);
  let odskociAvatara = $state<Record<string, number>>({});
  let avatarJeNemiran = $state(false);
  function promijeniNemirAvatara(nemiran: boolean) {
    avatarJeNemiran = nemiran;
  }
  let porukaNaPotezu = $state('');
  let prethodnoJeNaPotezu = $state(false);

  interface Potez {
    id: number;
    redniBroj: number;
    igracId: string | null;
    vrsta: string;
    rijec: string | null;
    trazenaSlova: string | null;
    vrijeme: string;
  }

  const BRZE_PORUKE = [
    { poruka: 'pozdrav' as const, tekst: '👋 Bok!' },
    { poruka: 'sorry' as const, tekst: '😅 Nemoj zamjerit' },
    { poruka: 'dobro-odigrano' as const, tekst: '👏 Bravo!' },
    { poruka: 'najjaci' as const, tekst: '😎 Hvala' },
  ];

  const naziviKategorijaKolekcije: Record<string, string> = {
    imenica: 'Imenice',
    glagol: 'Glagoli',
    pridjev_prilog: 'Pridjevi i prilozi',
    zamjenica: 'Zamjenice',
    broj: 'Brojevi',
    prijedlog: 'Prijedlozi',
    veznik: 'Veznici',
    cestica: 'Čestice',
    uzvik: 'Usklici',
    vlastito_ime: 'Vlastita imena',
  };

  function normalizirajRijecPoteza(nastavak: string): string {
    return sastaviRijecUnosa(prefiksRijeci, nastavak);
  }

  function posaljiPotez() {
    const rijec = normalizirajRijecPoteza(unosNastavkaRijeci);
    if (jeTutorial && stanje.tutorialPauza) return;
    if (jeTutorial && stanje.tutorialPrilikaRijec && rijec !== stanje.tutorialPrilikaRijec) {
      prikaziGreskuPoteza(PORUKE.tutorialPrilikaDrugaRijec(stanje.tutorialPrilikaRijec));
      prefillajTutorialPriliku();
      return;
    }
    const putanja: PutanjaNaredbePoteza = potvrdenMobilni === true ? 'mobilni' : 'desktop';
    // #222 C02/C04: guard na razini naredbe (ne samo gumb).
    if (putanja === 'mobilni' && mobilniDijalogOtvoren) return;
    if (putanja === 'mobilni') {
      if (!mobilnaSocketSpremna()) return;
      if (
        !mozePoslatiRijec({
          ...mobilniKontekstPoteza,
          vezaSpremna: mobilnaVezaSpremnaUi && mobilnaSocketSpremna(),
          slanjeUTijeku: kontrolerSlanja.slanjeUTijeku(),
          mozePokrenuti: kontrolerSlanja.mozePokrenuti(),
          rijecZaSlanje: rijec || null,
          duljinaPrefiksa: prefiksRijeci.length,
          stickyOdbijenaRijec: odbijenaNepostojecaRijec ?? iskoristenaRijec,
          dijalogOtvoren: mobilniDijalogOtvoren,
        })
      ) {
        return;
      }
    } else {
      // Prefiks-only (prazan nastavak) je valjana riječ od točno trazenaSlova — RS-05/RS-06.
      if (!rijec || rijec.length < prefiksRijeci.length || !kontrolerSlanja.mozePokrenuti()) return;
      if (odbijenaNepostojecaRijec !== null && rijec === odbijenaNepostojecaRijec) return;
      if (iskoristenaRijec !== null && rijec === iskoristenaRijec) return;
      if (!stanje.partijaId || !stanje.turnToken) return;
      if (neZnamDijalog || napustiDijalog) return;
    }
    if (!stanje.mojIgracId) return;
    const zahtjev = kontrolerSlanja.pokreniZahtjev({
      partijaId: stanje.partijaId!,
      turnToken: stanje.turnToken!,
      vrsta: 'rijec',
      rijec,
      putanja,
      igracId: stanje.mojIgracId,
      draftRev,
    });
    if (!zahtjev) return;
    if (jeTutorial) {
      tutorialPokusajRijeci += 1;
      tutorialSlanjeMs = Date.now();
    }
    porukaPoteza = null;
    iskoristenaRijec = null;
    iskoristeniOblik = null;
    vlastitoImeRijec = null;
    draftOciscenZaRequestId = null;
    // #161: ne prazni unos tijekom validacije — iOS tipkovnica ostaje; briše se tek na prihvaćanju.
    dohvatiSocket()
      .timeout(TRAJANJE_CEKANJA_POTVRDE_MS)
      .emit(
        'potez:rijec',
        {
          rijec,
          turnToken: zahtjev.turnToken,
          partijaId: zahtjev.partijaId,
          requestId: zahtjev.requestId,
        },
        (greska: Error | null, potvrda?: PotvrdaNaredbePoteza) => {
          if (greska || !potvrda) {
            kontrolerSlanja.naTransportniTimeout(zahtjev.requestId);
            return;
          }
          obradiPotvrduNaredbe(potvrda);
        },
      );
    // Mobilni path: ne forsiraj refocus (korisnik može imati zatvorenu tipkovnicu).
    if (putanja !== 'mobilni') {
      queueMicrotask(() => unosInput?.focus({ preventScroll: true }));
    }
  }

  function nastaviTrening() {
    dohvatiSocket()?.emit('trening:nastavi', {});
  }

  function prilagodiOblak(element: HTMLElement) {
    let okvir = 0;
    const izmjeri = () => {
      cancelAnimationFrame(okvir);
      okvir = requestAnimationFrame(() => {
        element.style.whiteSpace = 'nowrap';
        const stil = getComputedStyle(element);
        const sirina = (element.parentElement?.clientWidth ?? element.clientWidth)
          - parseFloat(stil.paddingLeft) - parseFloat(stil.paddingRight)
          - parseFloat(stil.borderLeftWidth) - parseFloat(stil.borderRightWidth);
        const tekst = element.querySelector('strong');
        // Mora pratiti .rijec-oblak CSS (22 mobitel / 26 desktop); inače inline prepisuje stil.
        const osnovnaVelicina = matchMedia('(min-width: 1000px)').matches ? 26 : 22;
        for (let velicina = osnovnaVelicina; velicina >= 12; velicina -= 1) {
          element.style.fontSize = `${velicina}px`;
          if (!tekst || tekst.getBoundingClientRect().width <= sirina) break;
        }
        element.style.whiteSpace = 'normal';
      });
    };
    const promjene = new MutationObserver(izmjeri);
    promjene.observe(element, { childList: true, subtree: true, characterData: true });
    const dimenzije = new ResizeObserver(izmjeri);
    if (element.parentElement) dimenzije.observe(element.parentElement);
    document.fonts.addEventListener('loadingdone', izmjeri);
    izmjeri();
    return { destroy() {
      cancelAnimationFrame(okvir);
      promjene.disconnect();
      dimenzije.disconnect();
      document.fonts.removeEventListener('loadingdone', izmjeri);
    } };
  }

  function posaljiNeZnam() {
    // #222 C02/C04: X — guard na razini naredbe prije dijaloga.
    if (jeTutorial && (stanje.tutorialPauza || stanje.tutorialPrilikaRijec)) return;
    if (tutorialJosNijeOdigraoPrvuRijec()) {
      tutorialPredajaBlokada = true;
      zabiljeziUmamiDogadjaj('tutorial-predaja', { blokirano: 'da' });
      if (partijaId) posaljiTutorialAnalitiku({ partijaId, predajaBlokirana: true });
      return;
    }
    if (jeTutorial) {
      zabiljeziUmamiDogadjaj('tutorial-predaja', { blokirano: 'ne' });
      if (partijaId) posaljiTutorialAnalitiku({ partijaId, predajaBlokirana: false });
    }
    if (potvrdenMobilni === true && mobilniDijalogOtvoren) return;
    if (potvrdenMobilni === true) {
      if (!mobilnaSocketSpremna()) return;
      if (
        !mozePredatiX({
          ...mobilniKontekstPoteza,
          vezaSpremna: mobilnaVezaSpremnaUi && mobilnaSocketSpremna(),
          slanjeUTijeku: kontrolerSlanja.slanjeUTijeku(),
          trajanjePotezaSek: stanje.trajanjePotezaSek,
          mozePokrenuti: kontrolerSlanja.mozePokrenuti(),
          dijalogOtvoren: mobilniDijalogOtvoren,
          dozvoliUzTimer: true,
        })
      ) {
        return;
      }
      if (!stanje.partijaId || !stanje.turnToken) return;
      predajaStamp = {
        partijaId: stanje.partijaId,
        turnToken: stanje.turnToken,
        putanja: 'mobilni',
      };
    } else {
      if (!kontrolerSlanja.mozePokrenuti() || kontrolerSlanja.slanjeUTijeku()) return;
      if (neZnamDijalog || napustiDijalog) return;
      predajaStamp = null;
    }
    neZnamDijalog = true;
    dijalogIgnoriraKlikDo = performance.now() + 450;
  }

  /**
   * Emitira `potez:ne-znam`.
   * `zahtijevaPredajaStamp` — X potvrda s predajaStamp; napuštanje partije ne koristi stamp.
   */
  function izvrsiPredajuPoteza(opcije: { zahtijevaPredajaStamp: boolean }): boolean {
    if (!stanje.partijaId || !stanje.turnToken || !stanje.mojIgracId) return false;
    if (opcije.zahtijevaPredajaStamp) {
      if (
        !smijePotvrditiPredaju({
          stampPartijaId: predajaStamp?.partijaId,
          stampTurnToken: predajaStamp?.turnToken,
          aktualnaPartijaId: stanje.partijaId,
          aktualniTurnToken: stanje.turnToken,
        })
      ) {
        neZnamDijalog = false;
        predajaStamp = null;
        return false;
      }
      // Ponovna provjera dopuštenja u trenutku potvrde (X pravila).
      if (!mobilnaSocketSpremna()) {
        neZnamDijalog = false;
        predajaStamp = null;
        return false;
      }
      if (
        !mozePredatiX({
          ...mobilniKontekstPoteza,
          vezaSpremna: mobilnaVezaSpremnaUi && mobilnaSocketSpremna(),
          slanjeUTijeku: kontrolerSlanja.slanjeUTijeku(),
          trajanjePotezaSek: stanje.trajanjePotezaSek,
          mozePokrenuti: kontrolerSlanja.mozePokrenuti(),
          dozvoliUzTimer: true,
        })
      ) {
        neZnamDijalog = false;
        predajaStamp = null;
        return false;
      }
    }
    const putanja: PutanjaNaredbePoteza =
      predajaStamp?.putanja ?? (potvrdenMobilni === true ? 'mobilni' : 'desktop');
    const zahtjev = kontrolerSlanja.pokreniZahtjev({
      partijaId: stanje.partijaId,
      turnToken: stanje.turnToken,
      vrsta: 'ne-znam',
      putanja,
      igracId: stanje.mojIgracId,
      draftRev: 0,
    });
    if (!zahtjev) return false;
    neZnamDijalog = false;
    predajaStamp = null;
    dohvatiSocket()
      .timeout(TRAJANJE_CEKANJA_POTVRDE_MS)
      .emit(
        'potez:ne-znam',
        {
          turnToken: zahtjev.turnToken,
          partijaId: zahtjev.partijaId,
          requestId: zahtjev.requestId,
        },
        (greska: Error | null, potvrda?: PotvrdaNaredbePoteza) => {
          if (greska || !potvrda) {
            kontrolerSlanja.naTransportniTimeout(zahtjev.requestId);
            return;
          }
          obradiPotvrduNaredbe(potvrda);
        },
      );
    return true;
  }

  /** X dijalog — predaja poteza bez napuštanja partije. */
  function potvrdiNeZnam() {
    // Stamp (ne trenutni breakpoint) određuje treba li stamp provjera.
    izvrsiPredajuPoteza({ zahtijevaPredajaStamp: predajaStamp != null });
  }

  /** Predaja poteza + izlaz na pending odredište ili naslovnu (Back / leave dijalog). */
  function potvrdiNapustanje() {
    napustanjeMobilnogFokusa = true;
    napustiDijalog = false;
    ignorirajSljedeciPopstate = true;
    const odrediste = pendingOdrediste ?? '/';
    pendingOdrediste = null;
    predajPotezPriNapustanjuAkoTreba();
    ocistiLokalniIzlazak();
    nastaviPotvrdenuNavigaciju(odrediste);
  }

  function odustaniOdNapustanja() {
    napustiDijalog = false;
    pendingOdrediste = null;
    // Cancel ne radi dodatni push ako je već 'igra'.
    osigurajZastituPovijesti('igra');
  }

  function pokreniAnimacijuOdbijanjaGumba() {
    if (odbijanjeGumbaTimeout) clearTimeout(odbijanjeGumbaTimeout);
    posaljiOdbijen = true;
    odbijanjeGumbaTimeout = setTimeout(() => {
      posaljiOdbijen = false;
      odbijanjeGumbaTimeout = null;
    }, TRAJANJE_ODBIJANJA_GUMBA_MS);
  }

  function vratiFokusNaUnosNakonGreske() {
    // #222 C02: mobilni path ne reotvara tipkovnicu nakon odbijanja.
    if (potvrdenMobilni) return;
    void tick().then(() => {
      // #156: ne vraćaj fokus nakon isteka/eliminacije (kasni potez:odbijen).
      if (!jeNaPotezu) return;
      // #161: ne bounceaj tipkovnicu ako je input već fokusiran.
      if (document.activeElement === unosInput) return;
      unosInput?.focus({ preventScroll: true });
    });
  }

  function prikaziGreskuRijecNePostoji(odbijenaRijec: string) {
    porukaPoteza = null;
    iskoristenaRijec = null;
    iskoristeniOblik = null;
    vlastitoImeRijec = null;
    odbijenaNepostojecaRijec = odbijenaRijec;
    // Ako je igrač već promijenio unos prije serverskog odbijanja, ne forsiraj UI greške.
    if (normalizirajRijecPoteza(unosNastavkaRijeci) !== odbijenaRijec) return;
    brojGreskeUnosa += 1;
    vratiFokusNaUnosNakonGreske();
  }

  /**
   * Sticky UX kao RIJEC_NE_POSTOJI.
   * Mobitel (fokus): samo gumb „Riječ već bila”.
   * Desktop: precizna poruka; oblik → koji je prethodno odigran.
   */
  function prikaziGreskuRijecIskoristena(
    vecIskoristena: string,
    vecIskoristeniOblik: string | null = null,
  ) {
    porukaPoteza = null;
    odbijenaNepostojecaRijec = null;
    vlastitoImeRijec = null;
    iskoristenaRijec = vecIskoristena;
    iskoristeniOblik = vecIskoristeniOblik;
    if (normalizirajRijecPoteza(unosNastavkaRijeci) !== vecIskoristena) return;
    brojGreskeUnosa += 1;
    vratiFokusNaUnosNakonGreske();
  }

  function prikaziGreskuPoteza(poruka: string, odbijenoVlastitoIme: string | null = null) {
    odbijenaNepostojecaRijec = null;
    iskoristenaRijec = null;
    iskoristeniOblik = null;
    vlastitoImeRijec = odbijenoVlastitoIme;
    porukaPoteza = poruka;
    brojGreskeUnosa += 1;
    pokreniAnimacijuOdbijanjaGumba();
    vratiFokusNaUnosNakonGreske();
  }

  function ocistiTimeoutoveReakcija(): void {
    for (const timeoutId of reakcijeBubbleTimeoutIds) clearTimeout(timeoutId);
    reakcijeBubbleTimeoutIds.clear();
    if (reakcijeCooldownTimeoutId !== null) {
      clearTimeout(reakcijeCooldownTimeoutId);
      reakcijeCooldownTimeoutId = null;
    }
    reakcijeOnemogucene = false;
  }

  async function otvoriIzbornikReakcija(_event: MouseEvent) {
    if (potiskivanjeProlaznih) return;
    if (jeTrening || reakcijeOnemogucene) return;
    jeOtvorenIzbornikReakcija = !jeOtvorenIzbornikReakcija;
    if (jeOtvorenIzbornikReakcija) {
      await tick();
      gumbiReakcija[0]?.focus();
    }
  }

  function zatvoriIzbornikReakcija(vratiFokus = false) {
    // Čitanje mora biti untrack: effect na sustavBiraRijec inače postane ovisan
    // o zastavici i odmah zatvori izbornik koji je igrač upravo otvorio.
    const bioOtvoren = untrack(() => jeOtvorenIzbornikReakcija);
    jeOtvorenIzbornikReakcija = false;
    if (untrack(() => potvrdenMobilni === true) && bioOtvoren) {
      untrack(() => zakaziPovratakMobilnogFokusa());
      return;
    }
    if (vratiFokus) vlastitoSjedaloGumb?.focus();
  }

  function posaljiReakciju(poruka: BrzaPoruka) {
    if (potiskivanjeProlaznih) return;
    if (jeTrening || reakcijeOnemogucene) return;
    dohvatiSocket().emit('reakcija:posalji', { poruka });
    zatvoriIzbornikReakcija(true);
    reakcijeOnemogucene = true;
    if (reakcijeCooldownTimeoutId !== null) clearTimeout(reakcijeCooldownTimeoutId);
    reakcijeCooldownTimeoutId = setTimeout(() => {
      reakcijeOnemogucene = false;
      reakcijeCooldownTimeoutId = null;
    }, 2000);
  }

  function predajPotezPriNapustanjuAkoTreba() {
    if (jeNaPotezu && stanje.partijaId && stanje.turnToken) {
      izvrsiPredajuPoteza({ zahtijevaPredajaStamp: false });
    }
  }

  function ocistiLokalniIzlazak() {
    napustanjeMobilnogFokusa = true;
    zatvoriIzbornikReakcija();
    // Prvo lokalno: ugasi SFX i ignoriraj kasne evente prije nego server pošalje eliminaciju/poteze.
    napustiLokalnuPartiju();
    zaustaviGovor();
    try {
      dohvatiSocket().emit('partija:izadji');
    } catch {
      // Socket može biti već zatvoren pri brzom odlasku — lokalno čišćenje je autoritet.
      /* ignore */
    }
  }

  function nastaviPotvrdenuNavigaciju(odrediste: PendingOdrediste | string) {
    const putanja =
      typeof odrediste === 'string' ? odrediste : putanjaPendingOdredista(odrediste);
    potvrdenaNavigacijaUTijeku = true;
    pendingOdrediste = null;
    void goto(putanja).finally(() => {
      potvrdenaNavigacijaUTijeku = false;
    });
  }

  /** Zadani izlaz (promatrač / legacy) → naslovnica. */
  function napustiPartiju() {
    predajPotezPriNapustanjuAkoTreba();
    ocistiLokalniIzlazak();
    nastaviPotvrdenuNavigaciju('/');
  }

  /** Sprječava dvostruko čišćenje / petlju popstate → goto → beforeNavigate. */
  let odlazakNakonZavrsetkaUTijeku = false;

  function napustiPrivatnuSobuAkoTreba(odredistePathname: string | null): void {
    const privatna = Boolean(stanje.kraj?.jePrivatna || stanje.jePrivatna);
    const zivaPrivatnaPartija = jePrivatnaPartijaJosAktivna({
      jePrivatna: privatna,
      partijaId: stanje.partijaId,
      imaKraj: Boolean(stanje.kraj),
      statusSpremanja: stanje.statusSpremanja,
    });
    if (
      !trebaNapustitiPrivatnuSobuPriOdlasku({
        jePrivatna: privatna,
        zivaPrivatnaPartija,
        kodSobe: stanje.kraj?.kodSobe ?? stanje.kodSobe,
        odredistePathname,
      })
    ) {
      return;
    }
    emitirajIzlazakIzPrivatneSobe((dogadaj) => dohvatiSocket().emit(dogadaj));
  }

  /**
   * #192: izlaz s pregleda završene partije na ovoj ruti.
   * Čisti store i emitira izadji samo ako store još drži ISTU partiju —
   * nikad ne dira aktivnu drugu partiju B.
   */
  function napustiNakonZavrsetka(zavrsenaId = partijaId): void {
    napustanjeMobilnogFokusa = true;
    const akcija = akcijaNakonPregledaZavrsenePartije({
      zavrsenaPartijaId: zavrsenaId,
      stanjePartijaId: stanje.partijaId,
    });
    if (!akcija) return;
    oznaciPartijuZavrsenom(akcija.oznaciId);
    zatvoriIzbornikReakcija();
    if (!akcija.ocistiLokalno) return;
    napustiLokalnuPartiju();
    zaustaviGovor();
    if (!akcija.emitirajIzadji) return;
    try {
      dohvatiSocket().emit('partija:izadji');
    } catch {
      /* ignore */
    }
  }

  /**
   * Čišćenje storea unmounta rezultate (i CTA link) — zato preventDefault + goto,
   * inače href navigacija propadne kad se <a> makne iz DOM-a.
   */
  function napustiNakonZavrsetkaNaPutanju(putanja: string, event?: MouseEvent): void {
    event?.preventDefault();
    if (odlazakNakonZavrsetkaUTijeku) return;
    odlazakNakonZavrsetkaUTijeku = true;
    const kodSobe = stanje.kraj?.kodSobe ?? stanje.kodSobe;
    const privatna = Boolean(stanje.kraj?.jePrivatna || stanje.jePrivatna);
    if (
      trebaNapustitiPrivatnuSobuPriOdlasku({
        jePrivatna: privatna,
        zivaPrivatnaPartija: false,
        kodSobe,
        odredistePathname: putanja,
      })
    ) {
      emitirajIzlazakIzPrivatneSobe((dogadaj) => dohvatiSocket().emit(dogadaj));
    }
    napustiNakonZavrsetka(partijaId);
    if (putanja.startsWith('/red')) {
      postaviNamjeruUlaskaURed();
    }
    void goto(putanja, { replaceState: true }).finally(() => {
      odlazakNakonZavrsetkaUTijeku = false;
    });
  }

  function napustiNakonZavrsetkaNaNaslovnu(event?: MouseEvent): void {
    napustiNakonZavrsetkaNaPutanju('/', event);
  }

  function napustiTreningNaBrzuIgru(event?: MouseEvent): void {
    zabiljeziUmamiDogadjaj('mod-klik', { mod: 'brza_igra', izvor: 'zavrsetak_treninga' });
    napustiNakonZavrsetkaNaPutanju(putanjaBrzeIgre(), event);
  }

  function pratiVisinuDocka(node: HTMLElement) {
    const mjeri = () => {
      if (!node.querySelector('[data-testid="kaladont-tipkovnica"]')) return;
      const visina = node.offsetHeight;
      if (visina > 0) visinaMobilnogDocka = visina;
    };
    mjeri();
    const promatrac = new ResizeObserver(mjeri);
    promatrac.observe(node);
    return {
      destroy() {
        promatrac.disconnect();
      },
    };
  }

  function klikJeUnutar(cilj: EventTarget | null, cvor: Element | null | undefined): boolean {
    return Boolean(cvor && cilj instanceof Node && cvor.contains(cilj));
  }

  function zatvoriIzbornikKlikomIzvan(event: MouseEvent) {
    const cilj = event.target;
    // Zatvori samo izbornik čiji otvarač/sadržaj nije meta klika.
    // Profil u zaglavlju (također aria-haspopup=menu) mora zatvoriti oba.
    if (izbornikPrijaveIgracaId) {
      const sjedalo = document.querySelector(`[data-igrac-id="${CSS.escape(izbornikPrijaveIgracaId)}"]`);
      const otvaracPrijave = sjedalo?.querySelector<HTMLElement>('[aria-haspopup="menu"]');
      if (!klikJeUnutar(cilj, sjedalo) && !klikJeUnutar(cilj, otvaracPrijave)) {
        zatvoriIzbornikPrijave();
      }
    }
    if (!jeOtvorenIzbornikReakcija) return;
    if (klikJeUnutar(cilj, izbornikReakcija) || klikJeUnutar(cilj, vlastitoSjedaloGumb)) return;
    zatvoriIzbornikReakcija();
  }

  function imeIgraca(igracId: string): string {
    const sjedalo = stanje.sjedala.find((s) => s.igracId === igracId);
    if (sjedalo) return prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak);
    const plasman = stanje.kraj?.plasmani.find((p) => p.igracId === igracId);
    if (plasman) return prikazImenaIgraca(plasman.jeBot, plasman.nadimak);
    return igracId;
  }

  function ocistiTimerToastaNagrade(): void {
    if (toastNagradeTimer) {
      clearTimeout(toastNagradeTimer);
      toastNagradeTimer = null;
    }
  }

  function rasporediIstekToastaNagrade(stanjeToasta: StanjeKontroleraToastaNagrade): void {
    ocistiTimerToastaNagrade();
    if (!toastNagradeJeVidljiv(stanjeToasta) || stanjeToasta.istekMs == null) return;
    const kasnjenje = Math.max(0, stanjeToasta.istekMs - Date.now());
    toastNagradeTimer = setTimeout(() => {
      toastNagradeTimer = null;
      toastNagrade = istekToastaNagrade(toastNagrade, Date.now());
    }, kasnjenje);
  }

  function primijeniToastNagrade(stanjeToasta: StanjeKontroleraToastaNagrade): void {
    toastNagrade = stanjeToasta;
    rasporediIstekToastaNagrade(stanjeToasta);
  }

  function storageToastova(): Pick<Storage, 'getItem' | 'setItem'> | null {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  }

  function zapamtiTrajniToast(partijaId: string, kljuc: string): void {
    vidjeniTrajniToastovi.add(kljuc);
    zapamtiVidjeniToastNagrade(storageToastova(), partijaId, kljuc);
  }

  function prikaziTrajnuNagradu(sadrzaj: SadrzajToastaNagrade, dogadajId: string): void {
    const potiskivanje = jePotiskivanjeProlaznihEfekata();
    const novo = filtrirajSadrzajToastaNagrade(sadrzaj, potiskivanje);
    if (!novo) return;
    const bazaSadrzaj = toastNagrade.sadrzaj
      ? filtrirajSadrzajToastaNagrade(toastNagrade.sadrzaj, potiskivanje)
      : null;
    const baza = bazaSadrzaj
      ? { ...toastNagrade, sadrzaj: bazaSadrzaj }
      : praznoStanjeToastaNagrade();
    primijeniToastNagrade(
      postaviSpojeniToastNagrade(baza, novo, dogadajId, Date.now(), undefined, vezaJeKriticna(stanjeVeze)),
    );
  }

  function staviTrajnuURedIliPrikazi(
    partijaId: string,
    dogadajId: string,
    sadrzaj: SadrzajToastaNagrade,
    kljuceviZaRed: readonly string[] = [dogadajId],
  ): void {
    const ekranGotov = prikazRutePartije === 'rezultati' || prikazRutePartije === 'zavrsena_info';
    if (ekranGotov || partijaId !== stanje.partijaId) return;
    const greskaVidljiva = potvrdenMobilni === true && mobilnaGreska != null;
    if (greskaVidljiva) {
      const istiRed = redCekanjaToasta?.partijaId === partijaId ? redCekanjaToasta : null;
      const spojeno = spojiSadrzajToastaNagrade(istiRed?.sadrzaj ?? null, sadrzaj);
      if (!spojeno) return;
      const kljucevi = [...new Set([...(istiRed?.kljucevi ?? []), ...kljuceviZaRed])];
      redCekanjaToasta = { partijaId, dogadajId, sadrzaj: spojeno, kljucevi };
      return;
    }
    prikaziTrajnuNagradu(sadrzaj, dogadajId);
  }

  /** Toast samo iz payloada vlastitog potez:prihvacen — jedan dogadajId, bez globalnog stanja. */
  function prijaviToastIzPrihvacenogPoteza(potez: PrihvacenPotez): void {
    const feedback = izracunajFeedbackPrihvacenogPoteza({
      mojPotez: potez.igracId === stanje.mojIgracId,
      dozvvoliJednokratniEfekt: true,
      dogadajId: potez.dogadajId,
      rijec: potez.rijec,
      pravila: stanje.pravila,
      nagrada: potez.nagrada,
      iskustvo: potez.iskustvo,
      otkljucavanje: potez.otkljucavanje,
    });
    if (!feedback) return;
    // C07 po retku: toast riječi na mobitelu ostaje ugašen.
    const filtrirano = filtrirajSadrzajToastaNagrade(feedback.sadrzaj, jePotiskivanjeProlaznihEfekata());
    if (!filtrirano) {
      zabiljeziDogadajToastaBezPrikaza(feedback, vidjeniDogadajiToastaNagrade);
      return;
    }
    primijeniToastNagrade(
      prijaviFeedbackToastaNagrade(
        toastNagrade,
        { ...feedback, sadrzaj: filtrirano },
        uMobilnomFokusu,
        Date.now(),
        vidjeniDogadajiToastaNagrade,
        undefined,
        vezaJeKriticna(stanjeVeze),
      ),
    );
  }

  $effect(() => {
    if (stanje.partijaId !== prethodnaPartijaToastaNagrade) {
      prethodnaPartijaToastaNagrade = stanje.partijaId;
      prethodniMobilniFokusZaToast = uMobilnomFokusu;
      baziranoZaPartiju = null;
      pobjedaToastDozvoljen = false;
      redCekanjaToasta = null;
      vidjeniDogadajiToastaNagrade = new Set<string>();
      vidjeniTrajniToastovi = procitajVidjeneToastoveNagrade(storageToastova(), stanje.partijaId);
      primijeniToastNagrade(praznoStanjeToastaNagrade());
    }
  });

  let prethodnaKriticnaZaToast = false;
  $effect(() => {
    const kriticna = vezaJeKriticna(stanjeVeze);
    if (kriticna === prethodnaKriticnaZaToast) return;
    prethodnaKriticnaZaToast = kriticna;
    if (!toastNagrade.sadrzaj) return;
    const sada = Date.now();
    primijeniToastNagrade(
      kriticna
        ? pauzirajToastNagradeZaKriticnu(toastNagrade, sada)
        : nastaviToastNagradeNakonKriticne(toastNagrade, sada),
    );
  });

  let prethodniLokalniPotezZaToast = false;
  $effect(() => {
    const naPotezu = lokalniNaPotezuZaPredIstek;
    if (naPotezu && !prethodniLokalniPotezZaToast && toastNagradeJeVidljiv(toastNagrade)) {
      primijeniToastNagrade(skratiToastNagradeZaTipkanje(toastNagrade, Date.now()));
    }
    prethodniLokalniPotezZaToast = naPotezu;
  });

  $effect(() => {
    // Legacy pauza toasta pri mobilnom fokusu — bezopasna na desktopu (C07 ne koristi za enqueue).
    const fokus = uMobilnomFokusu;
    if (fokus === prethodniMobilniFokusZaToast) return;
    prethodniMobilniFokusZaToast = fokus;
    if (!toastNagrade.sadrzaj) return;
    const sada = Date.now();
    primijeniToastNagrade(
      fokus
        ? pauzirajToastNagradeZaFokus(toastNagrade, sada)
        : nastaviToastNagradeNakonFokusa(toastNagrade, sada),
    );
  });

  function jeAktualnaPartija(): boolean {
    return stanje.partijaId === partijaId;
  }

  function oznakeZaRijecKolekcije(osnovnaRijec: string, oznake: OznakeNoveRijeci[] | undefined): OznakeNoveRijeci | null {
    return oznake?.find((stavka) => stavka.osnovnaRijec === osnovnaRijec) ?? null;
  }

  function eliminacijaIgraca(igracId: string): Eliminacija | undefined {
    return stanje.eliminacije.find((eliminacija) => eliminacija.igracId === igracId);
  }

  function kljucOdbijenih(id: string | undefined) {
    return id ? `kaladont-odbijene:${id}` : null;
  }

  function kljucPrihvacenihZaPrijavu(id: string | undefined) {
    return id ? `kaladont-prihvacene-prijava:${id}` : null;
  }

  function ucitajOdbijeneIzSpremnika(id: string | undefined) {
    const kljuc = kljucOdbijenih(id);
    if (!kljuc || typeof sessionStorage === 'undefined') return;
    try {
      const sirovo = sessionStorage.getItem(kljuc);
      if (!sirovo) return;
      const lista = JSON.parse(sirovo) as unknown;
      if (Array.isArray(lista)) odbijeneRijeci = lista.filter((stavka): stavka is string => typeof stavka === 'string');
    } catch {
      /* ignoriraj oštećen spremnik */
    }
  }

  function ucitajPrijavljeneOdbijene(id: string | undefined) {
    if (typeof sessionStorage === 'undefined') return;
    prijavljeneOdbijeneRijeci = new Set(procitajPrijavljeneOdbijene(sessionStorage, id));
    brojPrijavaDodavanje = prijavljeneOdbijeneRijeci.size;
    limitDodavanjeDosegnut = brojPrijavaDodavanje >= 3;
  }

  function zapamtiPrijavljeneOdbijene() {
    if (typeof sessionStorage === 'undefined') return;
    zapisiPrijavljeneOdbijene(sessionStorage, partijaId, prijavljeneOdbijeneRijeci);
  }

  function natpisPrijaveOdbijene(rijec: string) {
    return natpisGumbaPrijaveOdbijene({
      rijec,
      prijavljene: prijavljeneOdbijeneRijeci,
      uTijeku: prijavaOdbijeneUTijeku,
      limit: limitDodavanjeDosegnut,
    });
  }

  async function prijaviOdbijenuRijec(rijec: string, obavijest = false): Promise<IshodPrijaveOdbijene> {
    const normalizirana = normalizirajRijecPrijave(rijec);
    if (
      !partijaId
      || !normalizirana
      || prijavljeneOdbijeneRijeci.has(normalizirana)
      || prijavaOdbijeneUTijeku.has(normalizirana)
      || limitDodavanjeDosegnut
    ) {
      return { vrsta: 'preskoceno' };
    }
    prijavaOdbijeneUTijeku = new Set(prijavaOdbijeneUTijeku).add(normalizirana);
    try {
      const ishod = await posaljiPrijavuOdbijeneRijeci({
        partijaId,
        rijec: normalizirana,
        vecPrijavljeno: false,
        uTijeku: false,
        limit: false,
      });
      if (ishod.vrsta === 'prijavljeno') {
        prijavljeneOdbijeneRijeci = new Set(prijavljeneOdbijeneRijeci).add(normalizirana);
        if (ishod.brojiLimit) {
          brojPrijavaDodavanje += 1;
          if (brojPrijavaDodavanje >= 3) limitDodavanjeDosegnut = true;
        }
        zapamtiPrijavljeneOdbijene();
        if (obavijest && ishod.brojiLimit && gameplayZavrsen) {
          pokaziUspjeh(PORUKA_ZAHVALE_ODBIJENE, 7000);
        }
      } else if (ishod.vrsta === 'limit') {
        limitDodavanjeDosegnut = true;
      }
      return ishod;
    } finally {
      const novi = new Set(prijavaOdbijeneUTijeku);
      novi.delete(normalizirana);
      prijavaOdbijeneUTijeku = novi;
    }
  }

  function zadrziMobilnuGresku(ms = 2000) {
    if (!mobilnaGreska) return;
    const sada = Date.now();
    const istjek = Math.max(mobilnaGreska.expiresAt, sada + ms);
    mobilnaGreska = { ...mobilnaGreska, expiresAt: istjek };
    mobilnaGreskaSadaMs = sada;
    if (mobilnaGreskaTimeout !== null) clearTimeout(mobilnaGreskaTimeout);
    const requestId = mobilnaGreska.requestId;
    mobilnaGreskaTimeout = setTimeout(() => {
      mobilnaGreskaTimeout = null;
      if (smijeUklonitiTimeoutom({ trenutna: mobilnaGreska, timeoutRequestId: requestId })) {
        mobilnaGreska = null;
      }
    }, Math.max(0, istjek - sada));
  }

  async function prijaviOdbijenuUzGresku(rijec: string) {
    porukaNeuspjelaPrijava = null;
    zadrziMobilnuGresku(2000);
    const ishod = await prijaviOdbijenuRijec(rijec, false);
    if (ishod.vrsta === 'greska') {
      porukaNeuspjelaPrijava = PORUKA_NEUSPJELA_PRIJAVA;
      zadrziMobilnuGresku(2000);
      return;
    }
    porukaNeuspjelaPrijava = null;
    if (ishod.vrsta === 'prijavljeno') zadrziMobilnuGresku(2000);
  }

  function spremiOdbijene(id: string | undefined, lista: string[]) {
    const kljuc = kljucOdbijenih(id);
    if (!kljuc || typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(kljuc, JSON.stringify(lista));
    } catch {
      /* kvota / privatni način */
    }
  }

  function kljucPotezaZaDijeljenje(id: string | undefined): string | null {
    return id ? `kaladont_dijeljenje_potezi_${id}` : null;
  }

  function spremiPotezeZaDijeljenje(id: string | undefined, lista: typeof poteziZaDijeljenje) {
    const kljuc = kljucPotezaZaDijeljenje(id);
    if (!kljuc || typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(kljuc, JSON.stringify(lista));
    } catch {
      /* kvota / privatni način */
    }
  }

  function ucitajPotezeZaDijeljenje(id: string | undefined) {
    const kljuc = kljucPotezaZaDijeljenje(id);
    if (!kljuc || typeof sessionStorage === 'undefined') return;
    try {
      const sirovo = sessionStorage.getItem(kljuc);
      if (!sirovo) return;
      const lista = JSON.parse(sirovo) as unknown;
      if (!Array.isArray(lista)) return;
      const ucitano: typeof poteziZaDijeljenje = [];
      for (const stavka of lista) {
        if (!stavka || typeof stavka !== 'object') continue;
        const rijec = 'rijec' in stavka && typeof stavka.rijec === 'string' ? stavka.rijec : null;
        const igracId = 'igracId' in stavka && typeof stavka.igracId === 'string' ? stavka.igracId : null;
        const kljuc = 'kljuc' in stavka && typeof stavka.kljuc === 'string' ? stavka.kljuc : `lokalni-${ucitano.length + 1}`;
        if (!rijec) continue;
        ucitano.push({ igracId, rijec, kljuc });
      }
      if (ucitano.length > 0) poteziZaDijeljenje = ucitano;
    } catch {
      /* ignoriraj oštećen spremnik */
    }
  }

  function kljucBrojaMojihRijeci(id: string | undefined): string | null {
    return id ? `kaladont_dijeljenje_moje_rijeci_${id}` : null;
  }

  function spremiBrojMojihRijeci(id: string | undefined, broj: number) {
    const kljuc = kljucBrojaMojihRijeci(id);
    if (!kljuc || typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(kljuc, String(broj));
    } catch {
      /* kvota / privatni način */
    }
  }

  function ucitajBrojMojihRijeci(id: string | undefined) {
    const kljuc = kljucBrojaMojihRijeci(id);
    if (!kljuc || typeof sessionStorage === 'undefined') return;
    try {
      const sirovo = sessionStorage.getItem(kljuc);
      if (sirovo === null) return;
      const broj = Number(sirovo);
      if (Number.isInteger(broj) && broj >= 0) brojMojihRijeciZaDijeljenje = broj;
    } catch {
      /* ignoriraj oštećen spremnik */
    }
  }

  function zapamtiMojuRijecZaDijeljenje(rijec: string | null) {
    if (!rijec || !stanje.mojIgracId) return;
    brojMojihRijeciZaDijeljenje = (brojMojihRijeciZaDijeljenje ?? 0) + 1;
    spremiBrojMojihRijeci(partijaId, brojMojihRijeciZaDijeljenje);
  }

  function obnoviBrojacMojihRijeci(id: string | undefined) {
    brojMojihRijeciZaDijeljenje = null;
    ucitajBrojMojihRijeci(id);
    if (brojMojihRijeciZaDijeljenje === null && id) {
      brojMojihRijeciZaDijeljenje = 0;
      spremiBrojMojihRijeci(id, 0);
    }
  }

  function zapamtiPotezZaDijeljenje(igracId: string | null, rijec: string | null, kljuc?: string) {
    if (!rijec) return;
    const normalizirana = rijec.normalize('NFC').trim().toLowerCase();
    if (!normalizirana) return;
    const kljucPoteza = kljuc ?? `lokalni-${++lokalniKljucDijeljenja}`;
    if (poteziZaDijeljenje.some((potez) => potez.kljuc === kljucPoteza)) return;
    poteziZaDijeljenje = [...poteziZaDijeljenje, { igracId, rijec: normalizirana, kljuc: kljucPoteza }];
    spremiPotezeZaDijeljenje(partijaId, poteziZaDijeljenje);
  }

  function brojMojihPotezaZaDijeljenje(lista: typeof poteziZaDijeljenje): number | null {
    if (!stanje.mojIgracId) return null;
    if (lista.length === 0) return 0;
    if (!lista.some((potez) => Boolean(potez.igracId))) return null;
    return lista.filter((potez) => potez.igracId === stanje.mojIgracId).length;
  }

  async function ucitajSvePotezeZaDijeljenje(id: string, pokusaj = 0, zahtjev = ucitavanjeDijeljenjaZahtjev): Promise<void> {
    const svi: { id: number; igracId: string | null; rijec: string | null }[] = [];
    let cursor: string | null = null;
    for (let stranica = 0; stranica < 20; stranica += 1) {
      const parametarCursora: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
      const odgovor: {
        potezi: { id: number; igracId: string | null; rijec: string | null }[];
        imaJos: boolean;
        sljedeciCursor: string | null;
      } = await api(`/partije/${id}/potezi?limit=500&smjer=asc${parametarCursora}`);
      if (partijaId !== id || zahtjev !== ucitavanjeDijeljenjaZahtjev) return;
      svi.push(...odgovor.potezi);
      if (!odgovor.imaJos || !odgovor.sljedeciCursor) {
        const saServera = svi
          .filter((potez) => Boolean(potez.rijec))
          .map((potez) => ({
            igracId: potez.igracId,
            rijec: potez.rijec,
            kljuc: `server-${potez.id}`,
          }));
        const lokalniBroj = brojMojihRijeciZaDijeljenje;
        const serverBroj = brojMojihPotezaZaDijeljenje(saServera);
        // Upis poteza je asinkron: prvi dohvat može propustiti zadnje riječi.
        if (
          pokusaj === 0
          && lokalniBroj !== null
          && (serverBroj === null || serverBroj < lokalniBroj)
        ) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          if (partijaId !== id || zahtjev !== ucitavanjeDijeljenjaZahtjev) return;
          await ucitajSvePotezeZaDijeljenje(id, 1, zahtjev);
          return;
        }
        if (partijaId !== id || zahtjev !== ucitavanjeDijeljenjaZahtjev) return;
        if (saServera.length > 0) {
          poteziZaDijeljenje = saServera;
          spremiPotezeZaDijeljenje(id, poteziZaDijeljenje);
        }
        const pripisivi = brojMojihPotezaZaDijeljenje(poteziZaDijeljenje);
        poteziZaDijeljenjePotpuni = pripisivi !== null;
        if (pripisivi !== null) {
          brojMojihRijeciZaDijeljenje = Math.max(pripisivi, lokalniBroj ?? 0);
          spremiBrojMojihRijeci(id, brojMojihRijeciZaDijeljenje);
        }
        return;
      }
      cursor = odgovor.sljedeciCursor;
    }
    if (partijaId !== id || zahtjev !== ucitavanjeDijeljenjaZahtjev) return;
    poteziZaDijeljenjePotpuni = false;
  }

  function spremiPrihvaceneZaPrijavu(id: string | undefined, lista: typeof lokalniPoteziZaPrijavu) {
    const kljuc = kljucPrihvacenihZaPrijavu(id);
    if (!kljuc || typeof sessionStorage === 'undefined') return;
    const rijeci = lista
      .map((potez) => potez.rijec?.normalize('NFC').trim().toLowerCase() ?? '')
      .filter(Boolean);
    try {
      sessionStorage.setItem(kljuc, JSON.stringify(rijeci));
    } catch {
      /* kvota / privatni način */
    }
  }

  /** Trening ne piše poteze u bazu — lokalni/session popis je jedini izvor za panel prijave. */
  function ucitajPrihvaceneZaPrijavuIzSpremnika(id: string | undefined) {
    const kljuc = kljucPrihvacenihZaPrijavu(id);
    if (!kljuc || typeof sessionStorage === 'undefined') return;
    try {
      const sirovo = sessionStorage.getItem(kljuc);
      if (!sirovo) return;
      const lista = JSON.parse(sirovo) as unknown;
      if (!Array.isArray(lista)) return;
      const postojece = new Set(
        lokalniPoteziZaPrijavu.map((potez) => potez.rijec?.normalize('NFC').trim().toLowerCase()).filter(Boolean),
      );
      const dopuna: typeof lokalniPoteziZaPrijavu = [];
      for (const stavka of lista) {
        if (typeof stavka !== 'string') continue;
        const rijec = stavka.normalize('NFC').trim().toLowerCase();
        if (!rijec || postojece.has(rijec)) continue;
        postojece.add(rijec);
        dopuna.push({
          id: -(dopuna.length + 1),
          redniBroj: 0,
          igracId: null,
          vrsta: 'rijec',
          rijec,
          trazenaSlova: null,
          vrijeme: new Date().toISOString(),
        });
      }
      if (dopuna.length > 0) lokalniPoteziZaPrijavu = [...lokalniPoteziZaPrijavu, ...dopuna];
    } catch {
      /* ignoriraj oštećen spremnik */
    }
  }

  function dodajOdbijenuRijec(rijec: string) {
    const normalizirana = rijec.normalize('NFC').trim().toLowerCase();
    if (!normalizirana || odbijeneRijeci.includes(normalizirana)) return;
    odbijeneRijeci = [...odbijeneRijeci, normalizirana];
    spremiOdbijene(partijaId, odbijeneRijeci);
  }

  function dodajPrihvacenuZaPrijavu(potez: {
    igracId: string | null;
    rijec: string;
    trazenaSlova: string | null;
  }) {
    const rijec = potez.rijec.normalize('NFC').trim().toLowerCase();
    if (!rijec || lokalniPoteziZaPrijavu.some((p) => p.rijec === rijec)) return;
    const lokalni: Potez = {
      id: -Date.now(),
      redniBroj: 0,
      igracId: potez.igracId,
      vrsta: 'rijec',
      rijec,
      trazenaSlova: potez.trazenaSlova,
      vrijeme: new Date().toISOString(),
    };
    lokalniPoteziZaPrijavu = [lokalni, ...lokalniPoteziZaPrijavu];
    spremiPrihvaceneZaPrijavu(partijaId, lokalniPoteziZaPrijavu);
    zapamtiPotezZaDijeljenje(potez.igracId, rijec);
  }

  function spojiPotezeZaPrijavuNajnovijePrvo(serverPotezi: Potez[], ucitajJos: boolean) {
    const sRijeci = serverPotezi.filter((potez) => potez.rijec);
    if (!ucitajJos) {
      // Prazan server (npr. trening bez zapisujePovijest) ne smije obrisati lokalni popis.
      if (sRijeci.length === 0) {
        ucitajPrihvaceneZaPrijavuIzSpremnika(partijaId);
        return;
      }
      // Ne uspoređuj client/DB vrijeme. Zadrži samo leading optimistic prefiks
      // (još neupisani najnoviji) dok ne naiđeš na riječ koja je već na server stranici.
      const serverRijeci = new Set(sRijeci.map((potez) => potez.rijec));
      const lokalniNoviji: Potez[] = [];
      for (const potez of lokalniPoteziZaPrijavu) {
        if (!potez.rijec) continue;
        if (serverRijeci.has(potez.rijec)) break;
        if (potez.id >= 0) break;
        lokalniNoviji.push(potez);
      }
      lokalniPoteziZaPrijavu = [...lokalniNoviji, ...sRijeci];
      spremiPrihvaceneZaPrijavu(partijaId, lokalniPoteziZaPrijavu);
      return;
    }
    if (sRijeci.length === 0) return;
    const postojece = new Set(lokalniPoteziZaPrijavu.map((potez) => potez.rijec).filter(Boolean));
    lokalniPoteziZaPrijavu = [
      ...lokalniPoteziZaPrijavu,
      ...sRijeci.filter((potez) => potez.rijec && !postojece.has(potez.rijec)),
    ];
    spremiPrihvaceneZaPrijavu(partijaId, lokalniPoteziZaPrijavu);
  }

  async function prijaviIgraca(igracId: string) {
    if (!partijaId || prijavljeniIgraci.has(igracId) || prijavaIgracaUTijeku.has(igracId)) return;
    prijavaIgracaUTijeku = new Set(prijavaIgracaUTijeku).add(igracId);
    try {
      await api<{ ok: boolean }>('/prijave-igraca', {
        method: 'POST',
        body: JSON.stringify({ partijaId, prijavljeniIgracId: igracId, razlog: 'pogrdan_nadimak' }),
      });
      prijavljeniIgraci = new Set(prijavljeniIgraci).add(igracId);
      zatvoriIzbornikPrijave();
      pokaziUspjeh('Igrač je prijavljen.');
    } catch {
      /* toast nije potreban za grešku; ostaje gumb aktivan */
    } finally {
      const novi = new Set(prijavaIgracaUTijeku);
      novi.delete(igracId);
      prijavaIgracaUTijeku = novi;
    }
  }

  function zatvoriIzbornikPrijave() {
    const bioOtvoren = izbornikPrijaveIgracaId != null;
    izbornikPrijaveIgracaId = null;
    if (bioOtvoren) zakaziPovratakMobilnogFokusa();
  }

  function otvoriIzbornikPrijaveIgraca(igracId: string, event: MouseEvent) {
    event.stopPropagation();
    if (jeTrening || igracId.startsWith('racunalo-')) return;
    const zatvara = izbornikPrijaveIgracaId === igracId;
    izbornikPrijaveIgracaId = zatvara ? null : igracId;
    zatvoriIzbornikReakcija();
    if (zatvara) zakaziPovratakMobilnogFokusa();
  }

  const igraciZaPrijavu = $derived(
    (stanje.kraj?.plasmani ?? stanje.sjedala)
      .filter((igrac) => igrac.igracId !== stanje.mojIgracId && !igrac.igracId.startsWith('racunalo-'))
      .map((igrac) => ({ igracId: igrac.igracId, nadimak: igrac.nadimak })),
  );

  function zadnjiPotezIgraca(igracId: string): Potez | null {
    if (!prikazanaRijec?.igracId || prikazanaRijec.vrsta === 'sustav_rijec') return null;
    if (prikazanaRijec.igracId !== igracId) return null;
    return prikazanaRijec;
  }

  function pobjednikPartije() {
    const plasmani = stanje.kraj?.plasmani ?? stanje.zavrsniPrijelaz?.plasmani;
    return plasmani?.find((igrac) => igrac.plasman === 1) ?? null;
  }

  const prikaziZavrsniSazetak = $derived(
    trebaZavrsniSazetak({
      partijaZavrsava: stanje.partijaZavrsava,
      zavrsniPrijelaz: stanje.zavrsniPrijelaz,
      imaKraj: Boolean(stanje.kraj),
      prikaziRezultate,
    }),
  );

  function statusEliminacije(eliminacija: Eliminacija): string {
    const oznake = {
      kaladont: stanje.pravila === 'klasicni' ? 'Ispao: nema nastavka' : 'Ispao: Kaladont',
      istek: 'Ispao: istek vremena',
      mrtva_slova_baza: 'Ispao: nema nastavka',
      mrtva_slova_iskoristeno: 'Ispao: sve iskorišteno',
      prekid: 'Ispao: izgubljena veza',
      ne_znam: 'Ispao: Ne znam',
    };
    return oznake[eliminacija.razlog];
  }

  /** Zadnja izrečena riječ u trenutku ispada, da na mobitelu ostane vidljivo tko ju je rekao. */
  function recenaRijecIspada(eliminacija: Eliminacija): { ime: string; rijec: string; sustav: boolean } | null {
    if (eliminacija.rijecUzrok && eliminacija.bodZa) {
      return { ime: imeIgraca(eliminacija.bodZa), rijec: eliminacija.rijecUzrok, sustav: false };
    }
    const rijec = prikazanaRijec?.rijec ?? stanje.zadnjaRijec;
    if (!rijec) return null;
    const sustav = prikazanaRijec?.vrsta === 'sustav_rijec' || stanje.zadnjaRijecVrsta === 'sustav_rijec';
    if (sustav) return { ime: 'Igra', rijec, sustav: true };
    const autor = prikazanaRijec?.igracId ?? stanje.zadnjaRijecIgracId;
    if (!autor) return null;
    return { ime: imeIgraca(autor), rijec, sustav: false };
  }

  function sazetakEliminacije(eliminacija: Eliminacija): string {
    if (eliminacija.razlog === 'kaladont') {
      const ime = imeIgraca(eliminacija.igracId);
      // Klasični: žrtva je sljedeći; copy ističe „nema nastavak”, ne „zbog kaladonta”.
      if (stanje.pravila === 'klasicni') {
        return `${ime} je ispao jer nema nastavak.`;
      }
      return `Trenutna riječ: kaladont. Ispada igrač koji je omogućio Kaladont: ${ime}.`;
    }
    if (eliminacija.razlog.startsWith('mrtva_slova')) {
      const rijec = eliminacija.rijecUzrok ?? prikazanaRijec?.rijec;
      const slova = eliminacija.slova?.toUpperCase();
      const ime = imeIgraca(eliminacija.igracId);
      // HINT PR14: vlastita mrtva slova — „Na ‘nt’ nema… Ana ispada.”
      if (slova) return `Na ‘${slova}’ nema dostupnog nastavka. ${ime} ispada.`;
      return `${rijec ? `Trenutna riječ: ${rijec}. ` : ''}Nema nastavka. ${ime} ispada.`;
    }
    const ime = imeIgraca(eliminacija.igracId);
    if (eliminacija.razlog === 'ne_znam') return `${ime} je ispao jer ne zna nastavak.`;
    if (eliminacija.razlog === 'istek') return `${ime} je ispao jer je isteklo vrijeme.`;
    if (eliminacija.razlog === 'prekid') return `${ime} je ispao jer je izgubio vezu.`;
    return `${ime} je ispao. ${statusEliminacije(eliminacija)}.`;
  }

  const fazaDokaza = $derived(stanje.faza === 'dokaz_nastavka' && stanje.dokaz !== null);
  const dokaz = $derived(stanje.dokaz);
  // HINT: Bruno koji čeka dokaz NIJE u eliminacije dok cekateljVecIspao=false.
  const jeEliminiran = $derived(stanje.eliminacije.some((e) => e.igracId === stanje.mojIgracId));
  const osobniRazlogMrtvihSlova = $derived(
    osobnaPorukaMrtvihSlova(stanje.eliminacije, stanje.mojIgracId),
  );
  const uzrocnaRijecSoftFeedbacka = $derived(
    uzrocnaRijecOsobnihMrtvihSlova(stanje.eliminacije, stanje.mojIgracId),
  );
  const gameplayZavrsen = $derived(
    jeGameplayZavrsen({
      partijaZavrsava: stanje.partijaZavrsava,
      zavrsniPrijelaz: stanje.zavrsniPrijelaz,
      imaKraj: Boolean(stanje.kraj),
      statusSpremanja: stanje.statusSpremanja,
    }),
  );
  /** Početno 3-2-1 na stolu (privatna/trening/izazov, ili rani ulazak u javnu). */
  const jePocetnoOdbrojavanje = $derived(
    stanje.runda === 0
      && !gameplayZavrsen
      && Boolean(stanje.pocetakPartijeIso ?? (stanje.sustavBiraRijec && stanje.istekIzboraIso)),
  );
  const rokPocetnogOdbrojavanja = $derived(
    stanje.pocetakPartijeIso ?? stanje.istekIzboraIso ?? null,
  );
  /** Client Ready waiting shell (Trening/Izazov) — postojeći „Igra počinje…”. */
  const jePripremaPocetka = $derived(
    !gameplayZavrsen
      && cekaClientReady({
        rutaPartijaId: partijaId ?? '',
        stanjePartijaId: stanje.partijaId,
        kontekst: stanje.kontekst,
        fazaPocetka: stanje.fazaPocetka,
        runda: stanje.runda,
        pocetakPartijeIso: stanje.pocetakPartijeIso,
        istekIzboraIso: stanje.istekIzboraIso,
        overlayMontiran: true,
      }),
  );
  /** Jedan početni shell: priprema, aktivno odbrojavanje i čekanje prve runde. */
  const jePocetniPrijelaz = $derived(jePripremaPocetka || jePocetnoOdbrojavanje);
  /**
   * Uvod treninga i izazova („Ti igraš prvi” i odbrojavanje) stoji na mjestu
   * trenutne riječi. Ostali dock tekstovi ostaju u docku.
   */
  const uvodNaMjestuRijeci = $derived((jeTrening || jeIzazov || jeTutorial) && jePocetniPrijelaz);
  const cekamDokaz = $derived(
    fazaDokaza
      && dokaz !== null
      && dokaz.cekateljId === stanje.mojIgracId
      && !dokaz.cekateljVecIspao
      && !gameplayZavrsen,
  );
  const jaDokazujem = $derived(
    fazaDokaza && dokaz !== null && dokaz.autorId === stanje.mojIgracId && !gameplayZavrsen,
  );
  const jeNaPotezu = $derived(
    stanje.naPotezuId === stanje.mojIgracId &&
      !jeEliminiran &&
      !stanje.sustavBiraRijec &&
      !jePocetniPrijelaz &&
      !stanje.ponistenaPoruka &&
      !gameplayZavrsen,
  );
  /** Otkucaji 5–1: samo lokalni igrač čiji potez (ili dokaz) odbrojava. Upozorenje čuju svi. */
  const lokalniNaPotezuZaPredIstek = $derived(
    Boolean(stanje.mojIgracId) &&
      stanje.mojIgracId === (stanje.dokaz?.autorId ?? stanje.naPotezuId),
  );
  $effect(() => {
    if (!lokalniNaPotezuZaPredIstek) return;
    const partijaId = stanje.partijaId;
    const istek = stanje.istekPotezaIso;
    if (!partijaId || !istek) return;
    const deadlineMs = Date.parse(istek);
    if (!Number.isFinite(deadlineMs)) return;
    zakaziZvukoveOdbrojavanja({
      partijaId,
      faza: 'zadnje-sekunde',
      deadlineKljuc: istek,
      deadlineMs,
      maxSek: 5,
      koristiPomakSata: true,
    });
    return () => {
      otkaziZvukoveOdbrojavanja({
        partijaId,
        faza: 'zadnje-sekunde',
        deadlineKljuc: istek,
      });
    };
  });
  const imaAktivnogIgracaNaPotezu = $derived(
    Boolean(stanje.naPotezuId) &&
      !stanje.eliminacije.some((igrac) => igrac.igracId === stanje.naPotezuId) &&
      !stanje.sustavBiraRijec &&
      !jePocetniPrijelaz &&
      !stanje.ponistenaPoruka &&
      !gameplayZavrsen,
  );
  const prikaziUnosPoteza = $derived(
    (imaAktivnogIgracaNaPotezu || Boolean(tutorialZadrzanaRijec)) && !jeEliminiran,
  );
  const prikazanaSjedala = $derived(
    izvediLokalniRedSjedala(stanje.sjedala, stanje.mojIgracId),
  );
  /** Desktop: zadrži postojeću politiku (nepoznato = dopušteno tijekom bootstrapa). */
  const vezaSpremna = $derived(stanjeVeze.stanje === 'spremno' || stanjeVeze.stanje === 'nepoznato');
  /**
   * Mobilni UI guard — reaktivan na stanjeVeze (ne na socket.connected proxy).
   * Stvarna naredba dodatno provjerava socket.connected u trenutku slanja.
   */
  const mobilnaVezaSpremnaUi = $derived(
    stanjeVeze.stanje === 'spremno' && stanjeVeze.spremnostPartije === 'spremna',
  );
  const prefiksRijeci = $derived(stanje.trazenaSlova?.normalize('NFC').trim() ?? '');
  const najviseZnakovaNastavka = $derived(Math.max(0, 31 - prefiksRijeci.length));
  const trenutnaNormaliziranaRijec = $derived(normalizirajRijecPoteza(unosNastavkaRijeci));

  function mobilnaSocketSpremna(): boolean {
    try {
      return dohvatiSocket().connected === true;
    } catch {
      return false;
    }
  }

  // #222 C02: zaključaj početni broj sjedala samo uz autoritativnu snimku aktualne partije.
  $effect(() => {
    const id = stanje.partijaId;
    const broj =
      id && id === partijaId && stanje.sjedala.length >= 2 ? stanje.sjedala.length : null;
    const sljedeci = azurirajZakljucaniBrojSjedala({
      partijaId: id && id === partijaId ? id : null,
      brojSjedala: broj,
      zakljucano: untrack(() => zakljucaniBrojSjedala),
    });
    zakljucaniBrojSjedala = sljedeci;
  });

  const mobilniLayout = $derived(
    odaberiMobilniGameplayLayout({
      jeMobilni: potvrdenMobilni,
      pocetniBrojSjedala: zakljucaniBrojSjedala?.broj ?? null,
    }),
  );
  /** C05: kompaktni stol dok je layout zaključan — bez flipa na legacy pri privremeno praznom redu. */
  const koristiKompaktniMobilniStol = $derived(
    potvrdenMobilni === true &&
      mobilniLayout === 'kompaktni' &&
      zakljucaniBrojSjedala !== null &&
      zakljucaniBrojSjedala.broj >= 2,
  );
  const fazaAktivnogPrikazaMobilni = $derived(
    !jePocetniPrijelaz &&
      !stanje.sustavBiraRijec &&
      !gameplayZavrsen &&
      !stanje.ponistenaPoruka,
  );
  const eliminiraniIdsMobilni = $derived(
    new Set(stanje.eliminacije.map((e) => e.igracId)),
  );
  const mobilniKontekstPoteza = $derived({
    rutaPartijaId: partijaId,
    storePartijaId: stanje.partijaId,
    mojIgracId: stanje.mojIgracId,
    naPotezuId: stanje.naPotezuId,
    turnToken: stanje.turnToken,
    eliminiran: jeEliminiran,
    sustavBiraRijec: stanje.sustavBiraRijec,
    terminal: gameplayZavrsen || Boolean(stanje.ponistenaPoruka) || jePocetniPrijelaz,
    vezaSpremna: mobilnaVezaSpremnaUi,
  });
  const mobilniDijalogOtvoren = $derived(neZnamDijalog || napustiDijalog);
  const mobilniMozeUrediti = $derived(
    mozeUreditiUnos(mobilniKontekstPoteza) && !mobilniDijalogOtvoren,
  );
  const mobilniXOnemogucen = $derived(
    !mozePredatiX({
      ...mobilniKontekstPoteza,
      slanjeUTijeku,
      trajanjePotezaSek: stanje.trajanjePotezaSek,
      mozePokrenuti: kontrolerSlanja.mozePokrenuti(),
      dozvoliUzTimer: true,
    }),
  );
  const mobilniMozePoslati = $derived(
    !mobilniDijalogOtvoren &&
      mozePoslatiRijec({
        ...mobilniKontekstPoteza,
        slanjeUTijeku,
        mozePokrenuti: kontrolerSlanja.mozePokrenuti(),
        rijecZaSlanje: trenutnaNormaliziranaRijec || null,
        duljinaPrefiksa: prefiksRijeci.length,
        stickyOdbijenaRijec: odbijenaNepostojecaRijec ?? iskoristenaRijec,
        dijalogOtvoren: mobilniDijalogOtvoren,
      }),
  );
  const cekaTudiPotez = $derived(
    imaAktivnogIgracaNaPotezu && stanje.naPotezuId !== stanje.mojIgracId,
  );
  const mobilniSklop = $derived(
    stanjeMobilnogSklopa({
      vezaSpremna: mobilnaVezaSpremnaUi,
      eliminiran: jeEliminiran,
      mozeUrediti: mobilniMozeUrediti,
      mozePoslati: mobilniMozePoslati,
      cekaTudiPotez,
    }),
  );
  const odlukaMobilnogDocka = $derived(
    odlukaDocka({
      eliminiran: jeEliminiran,
      mozeUrediti: mobilniMozeUrediti,
      jaDokazujem,
      jePocetniPrijelaz: jePocetniPrijelaz && !uvodNaMjestuRijeci,
      sustavBiraRijec: stanje.sustavBiraRijec && !uvodNaMjestuRijeci,
      gameplayZavrsen,
      zavrsniSazetak: prikaziZavrsniSazetak,
      fazaDokaza,
    }),
  );
  const mobilnaProlaznaObavijest = $derived(
    jePocetniPrijelaz
    || (stanje.sustavBiraRijec && !gameplayZavrsen)
    || prikaziZavrsniSazetak
    || (fazaDokaza && !jaDokazujem && !gameplayZavrsen),
  );
  /** Sav mobilni tekst u docku kreće na vrhu unosa. */
  const mobilniOdUnosa = $derived(
    (jeJavna || jeTrening) && (
      prikaziZavrsniSazetak
      || (stanje.sustavBiraRijec && !gameplayZavrsen && !jePocetniPrijelaz)
    ),
  );
  const prikaziMobilnogPromatraca = $derived(
    potvrdenMobilni === true &&
      !jeTrening &&
      smijePrikazatiPromatraca({
        jeEliminiran,
        imaKraj: Boolean(stanje.kraj),
        partijaZavrsava: stanje.partijaZavrsava,
        zavrsniPrijelaz: stanje.zavrsniPrijelaz,
        statusSpremanja: stanje.statusSpremanja,
        ponistena: Boolean(stanje.ponistenaPoruka),
      }),
  );
  const mobilniAriaLabela = $derived(
    tutorialZadrzanaRijec
      ? `Odigrana riječ ${tutorialZadrzanaRijec}`
      : mobilniSklop.status === 'povezivanje'
      ? 'Povezivanje'
      : mobilniSklop.status === 'ispao'
        ? 'Ispao si'
        : mobilniSklop.status === 'cekas-red'
          ? !gameplayZavrsen &&
            stanje.sjedala.find(
              (sjedalo) => sjedalo.igracId === (stanje.dokaz?.autorId ?? stanje.naPotezuId),
            )?.jeBot === true
            ? TEKST_BOT_RAZMISLJA
            : 'Čekaš svoj red'
          : mobilniSklop.status === 'neaktivan'
            ? 'Unos nije dostupan'
            : jaDokazujem
              ? `Dokaži nastavak na ${prefiksRijeci.toUpperCase()}`
              : `Dovrši riječ na ${prefiksRijeci.toUpperCase()}`,
  );
  const greskaRijecNePostoji = $derived(
    odbijenaNepostojecaRijec !== null && trenutnaNormaliziranaRijec === odbijenaNepostojecaRijec,
  );
  const greskaRijecIskoristena = $derived(
    iskoristenaRijec !== null && trenutnaNormaliziranaRijec === iskoristenaRijec,
  );
  /**
   * Na mobilnom fokusu greška ide na gumb; na desktopu ostaje klasična poruka iznad unosa.
   * Privremeno: mobilni slot greške ispod unosa oslanja se na uMobilnomFokusu === false
   * da greska*KaoPoruka ostane true (C04 zamjenjuje dedicated popup-om).
   */
  const greskaNePostojiNaGumbu = $derived(greskaRijecNePostoji && uMobilnomFokusu);
  const greskaNePostojiKaoPoruka = $derived(greskaRijecNePostoji && !uMobilnomFokusu);
  const greskaIskoristenaNaGumbu = $derived(greskaRijecIskoristena && uMobilnomFokusu);
  const greskaIskoristenaKaoPoruka = $derived(greskaRijecIskoristena && !uMobilnomFokusu);
  const greskaRijeciNaGumbu = $derived(greskaNePostojiNaGumbu || greskaIskoristenaNaGumbu);
  const posaljiTekstStanja = $derived(
    !jeNaPotezu
      ? null
      : posaljiOdbijen
        ? 'Odbijeno'
        : greskaNePostojiNaGumbu
          ? 'Riječ ne postoji'
          : greskaIskoristenaNaGumbu
            ? 'Riječ već bila'
            : slanjeUTijeku
              ? porukaCekanjaPotvrde
                ? 'Provjera…'
                : 'Šaljemo…'
              : null,
  );
  const imaPorukuPoteza = $derived(
    porukaPoteza !== null || greskaNePostojiKaoPoruka || greskaIskoristenaKaoPoruka,
  );
  const unosImaGresku = $derived(
    jeNaPotezu &&
      brojGreskeUnosa > 0 &&
      (porukaPoteza !== null || greskaRijecNePostoji || greskaRijecIskoristena),
  );
  $effect(() => {
    const sadaJeNaPotezu = jeNaPotezu && !stanje.ponistenaPoruka && !stanje.sustavBiraRijec && !gameplayZavrsen;
    if (sadaJeNaPotezu && !prethodnoJeNaPotezu) porukaNaPotezu = 'Na tebi je red.';
    prethodnoJeNaPotezu = sadaJeNaPotezu;
  });

  $effect(() => {
    if (stanje.ponistenaPoruka || stanje.sustavBiraRijec || gameplayZavrsen) zatvoriIzbornikReakcija();
  });

  let unosInput: HTMLInputElement | null = $state(null);

  function normalizirajUnos(element: HTMLInputElement) {
    const pocetak = element.selectionStart;
    const kraj = element.selectionEnd;
    const vrijednost = element.value;
    const pretvori = (tekst: string) => tekst.normalize('NFC').toLocaleLowerCase('hr-HR');
    // Greška RIJEC_NE_POSTOJI se gasi tek kad se normalizirana riječ stvarno promijeni (derived).
    // #222 C04: bump draftRev samo pri stvarnoj promjeni prihvaćene vrijednosti.
    postaviNastavakRijeci(pretvori(vrijednost));
    if (element.value === unosNastavkaRijeci) return;
    element.value = unosNastavkaRijeci;
    if (pocetak !== null && kraj !== null) element.setSelectionRange(pretvori(vrijednost.slice(0, pocetak)).length, pretvori(vrijednost.slice(0, kraj)).length);
  }

  /** Callback iz `pratiMobilniUnos` — osvježi overlay kad se promijeni red/slanje bez focus eventa. */
  let osvjeziMobilniFokus: (() => void) | null = null;

  function pratiMobilniUnos(element: HTMLElement, dijalog = false) {
    // Akcija se veže prije layout onMounta; inače okruženje ostane production.
    inicijalizirajDijagnostikuMobilnogFokusa({ okruzenje: $page.data.okruzenje });
    const vidljiviZaslon = window.visualViewport;
    const mobitel = window.matchMedia('(max-width: 999px)');
    let okvir = 0;
    let otpustanje = 0;
    let rafFollowId = 0;
    let zadrziPolozaj = false;
    let pozadinaZakljucana = false;
    let rafFollowPreostalo = 0;
    let unisten = false;
    const pritisni = () => { zadrziPolozaj = element.classList.contains('mobilni-potez'); };
    const otpusti = () => {
      cancelAnimationFrame(otpustanje);
      otpustanje = requestAnimationFrame(() => {
        if (unisten) return;
        zadrziPolozaj = false;
        osvjezi('pointerup');
      });
    };
    const zaustaviRafFollow = () => {
      rafFollowPreostalo = 0;
      cancelAnimationFrame(rafFollowId);
      rafFollowId = 0;
    };
    const ocisti = () => {
      zaustaviRafFollow();
      element.classList.remove('mobilni-potez');
      if (!dijalog) uMobilnomFokusu = false;
      for (const svojstvo of ['top', 'left', 'width', 'height', 'max-height']) element.style.removeProperty(svojstvo);
      if (pozadinaZakljucana) {
        otkljucajPozadinu();
        pozadinaZakljucana = false;
        zabiljeziMobilniFokus('scroll_lock', { scrollLock: false, detalj: 'otkljucaj' });
      }
    };
    const layoutZapisa = () => {
      // Bez aktivne dijagnostike ne radi querySelector / getBoundingClientRect.
      if (!dijagnostikaMobilnogFokusaAktivna()) return {};
      return snimiLayoutMobilnogFokusa({
        forma: element,
        input: unosInput,
        gumbPosalji: element.querySelector('.posalji-gumb'),
        gumbNeZnam: element.querySelector('.ne-znam-gumb'),
        timer: element.querySelector('.mobilni-timer-crta'),
        scrollLock: pozadinaZakljucana,
      });
    };
    const osvjezi = (razlog = 'osvjezi') => {
      cancelAnimationFrame(okvir);
      okvir = requestAnimationFrame(() => {
        if (unisten) return;
        // #156: tijekom slanja drži overlay i ako input kratko izgubi activeElement.
        const fokusiran =
          dijalog ||
          zadrziPolozaj ||
          element.contains(document.activeElement) ||
          (!dijalog && jeNaPotezu && slanjeUTijeku);
        if (!mobitel.matches || !fokusiran || (vidljiviZaslon && Math.abs(vidljiviZaslon.scale - 1) > 0.01)) {
          ocisti();
          return;
        }
        if (!vidljiviZaslon) {
          if (!dijalog) unosInput?.scrollIntoView({ block: 'nearest' });
          return;
        }
        if (dijalog) {
          element.style.top = `${vidljiviZaslon.offsetTop}px`;
          element.style.left = `${vidljiviZaslon.offsetLeft}px`;
          element.style.width = `${vidljiviZaslon.width}px`;
          element.style.height = `${vidljiviZaslon.height}px`;
          return;
        }
        const bioPotez = element.classList.contains('mobilni-potez');
        // Puni pokrov vidljivog viewporta: avatari ostaju u DOM-u, ali se ne vide iza forme.
        if (!bioPotez) {
          zakljucajPozadinu();
          pozadinaZakljucana = true;
          biljeziUlazakUMobilniFokus();
          zabiljeziMobilniFokus('scroll_lock', { scrollLock: true, detalj: 'zakljucaj' });
          // Dopunska zaštita: nekoliko RAF-ova nakon ulaska (glavni izvor ostaje vv resize/scroll).
          rafFollowPreostalo = 3;
        }
        element.classList.add('mobilni-potez');
        uMobilnomFokusu = true;
        const umetak = 8;
        element.style.left = `${vidljiviZaslon.offsetLeft + umetak}px`;
        element.style.width = `${Math.max(0, vidljiviZaslon.width - umetak * 2)}px`;
        element.style.top = `${vidljiviZaslon.offsetTop + umetak}px`;
        const visina = Math.max(0, vidljiviZaslon.height - umetak * 2);
        element.style.height = `${visina}px`;
        element.style.maxHeight = `${visina}px`;
        zabiljeziMobilniFokus(
          razlog === 'resize' ? 'vv_resize' : razlog === 'scroll' ? 'vv_scroll' : 'layout',
          {
            partijaId: stanje.partijaId ?? undefined,
            turnToken: stanje.turnToken,
            jeNaPotezu,
            gameplayZavrsen,
            activeJeUnos: document.activeElement === unosInput,
            detalj: razlog,
            ...layoutZapisa(),
          },
        );
        if (rafFollowPreostalo > 0) {
          rafFollowPreostalo -= 1;
          cancelAnimationFrame(rafFollowId);
          rafFollowId = requestAnimationFrame(() => {
            if (unisten) return;
            osvjezi('raf-follow');
          });
        }
      });
    };
    if (!dijalog) osvjeziMobilniFokus = () => osvjezi('effect');
    const dimenzije = new ResizeObserver(() => {
      if (!unisten) osvjezi('resize-observer');
    });
    dimenzije.observe(element);
    const naFocusIn = () => {
      zabiljeziMobilniFokus('focusin', {
        partijaId: stanje.partijaId ?? undefined,
        turnToken: stanje.turnToken,
        activeJeUnos: document.activeElement === unosInput,
      });
      osvjezi('focusin');
    };
    const naFocusOut = () => {
      zabiljeziMobilniFokus('focusout', {
        partijaId: stanje.partijaId ?? undefined,
        turnToken: stanje.turnToken,
      });
      osvjezi('focusout');
    };
    const naVvResize = () => osvjezi('resize');
    const naVvScroll = () => osvjezi('scroll');
    const naMq = () => osvjezi('mq');
    element.addEventListener('focusin', naFocusIn);
    element.addEventListener('focusout', naFocusOut);
    element.addEventListener('pointerdown', pritisni);
    window.addEventListener('pointerup', otpusti);
    window.addEventListener('pointercancel', otpusti);
    vidljiviZaslon?.addEventListener('resize', naVvResize);
    vidljiviZaslon?.addEventListener('scroll', naVvScroll);
    window.addEventListener('resize', naVvResize);
    mobitel.addEventListener('change', naMq);
    zabiljeziMobilniFokus('mount_forme', {
      partijaId: stanje.partijaId ?? undefined,
      inputDostupan: Boolean(unosInput),
    });
    osvjezi('mount');
    return { destroy() {
      unisten = true;
      cancelAnimationFrame(okvir);
      cancelAnimationFrame(otpustanje);
      zaustaviRafFollow();
      dimenzije.disconnect();
      element.removeEventListener('focusin', naFocusIn);
      element.removeEventListener('focusout', naFocusOut);
      element.removeEventListener('pointerdown', pritisni);
      window.removeEventListener('pointerup', otpusti);
      window.removeEventListener('pointercancel', otpusti);
      vidljiviZaslon?.removeEventListener('resize', naVvResize);
      vidljiviZaslon?.removeEventListener('scroll', naVvScroll);
      window.removeEventListener('resize', naVvResize);
      mobitel.removeEventListener('change', naMq);
      if (!dijalog) osvjeziMobilniFokus = null;
      zabiljeziMobilniFokus('unmount_forme', { partijaId: stanje.partijaId ?? undefined });
      ocisti();
    } };
  }

  // Kad se promijeni red ili završi slanje, ponovno procijeni overlay (bez focus eventa).
  $effect(() => {
    void jeNaPotezu;
    void slanjeUTijeku;
    if (!mobilniZaslon()) return;
    queueMicrotask(() => osvjeziMobilniFokus?.());
  });

  // Briši unos samo na stvarno novi potez (novi turnToken/prefiks).
  // Flicker jeNaPotezu (destroy forme + partija:stanje) ne smije obrisati tipkanje.
  // Autofokus: readiness + ograničeni recovery; namjerni blur ne restarta isti potez.
  const autofokusPoteza = stvoriAutofokusPoteza();
  let zadnjiKljucOciscenogUnosa: string | null = null;
  let korisnikJeFokusiraoUnos = false;
  let ocekivaniAutofokusPartijaId: string | null = null;
  let ocekivaniAutofokusTurnToken: string | null = null;
  let programskiFokusUnosaUTijeku = false;

  function naFokusMobilnogUnosa(event: FocusEvent) {
    if (potvrdenMobilni === true) mobilniFokusUhvacen = true;
    zabiljeziMobilniFokus('focusin', {
      partijaId: stanje.partijaId ?? undefined,
      turnToken: stanje.turnToken,
      activeJeUnos: event.currentTarget === unosInput,
      detalj: programskiFokusUnosaUTijeku ? 'programski-autofokus' : 'korisnicki-fokus',
    });
    if (programskiFokusUnosaUTijeku) return;
    korisnikJeFokusiraoUnos = true;
    if (autofokusPoteza.trebaPokusaj()) autofokusPoteza.biljeziDomFokus();
  }

  function naGubitakFokusaMobilnogUnosa(event: FocusEvent) {
    zabiljeziMobilniFokus('focusout', {
      partijaId: stanje.partijaId ?? undefined,
      turnToken: stanje.turnToken,
      jeNaPotezu,
      gameplayZavrsen,
    });
    if (potvrdenMobilni === true) {
      if (vracamFokusMobilnogUnosa) return;
      const relatedTarget = event.relatedTarget;
      requestAnimationFrame(() => {
        if (potvrdenMobilni !== true || vracamFokusMobilnogUnosa) return;
        const input = unosInput;
        if (
          !trebaVratitiFokusMobilnogUnosa({
            dijalogOtvoren: mobilniDijalogOtvoren,
            napustaPartiju: napustanjeMobilnogFokusa,
            input,
            relatedTarget,
            aktivniElement: document.activeElement,
          })
        ) {
          return;
        }
        if (!input || document.activeElement === input) return;
        vracamFokusMobilnogUnosa = true;
        try {
          input.focus({ preventScroll: true });
        } finally {
          vracamFokusMobilnogUnosa = false;
        }
      });
      return;
    }
    if (
      programskiFokusUnosaUTijeku ||
      !jeNaPotezu ||
      gameplayZavrsen ||
      slanjeUTijeku ||
      mobilniDijalogOtvoren
    ) {
      return;
    }
    const tehnicki = jeTehnickiGubitakFokusa({
      zatvaramBezPovijesti: false,
      dijalogOtvoren: false,
      input: unosInput,
      relatedTarget: event.relatedTarget,
    });
    if (tehnicki) return;
    korisnikJeFokusiraoUnos = false;
    autofokusPoteza.obiljeziNamjerniBlur();
    zabiljeziMobilniFokus('namjerni_blur', {
      partijaId: stanje.partijaId ?? undefined,
      turnToken: stanje.turnToken,
      namjernoZatvoren: true,
      detalj: 'mobilni-unos',
    });
  }

  function pokusajAutofokusSada(razlog: string) {
    if (!trebaAutofokusPoteza()) return;
    if (!autofokusPoteza.trebaPokusaj()) return;
    if (mobilniDijalogOtvoren) return;
    const uvjeti = {
      partijaId: stanje.partijaId,
      ocekivaniPartijaId: ocekivaniAutofokusPartijaId,
      turnToken: stanje.turnToken,
      ocekivaniTurnToken: ocekivaniAutofokusTurnToken,
      jeNaPotezu,
      jePocetniPrijelaz,
      gameplayZavrsen,
      namjernoZatvoren: autofokusPoteza.namjernoZatvoren(),
      input: unosInput,
    };
    if (!smijePokusatiAutofokus(uvjeti)) {
      zabiljeziMobilniFokus('autofokus_skip', {
        partijaId: stanje.partijaId ?? undefined,
        turnToken: stanje.turnToken,
        jeNaPotezu,
        gameplayZavrsen,
        namjernoZatvoren: autofokusPoteza.namjernoZatvoren(),
        inputDostupan: Boolean(unosInput),
        inputDisabled: Boolean(unosInput?.disabled),
        detalj: razlog,
      });
      return;
    }
    zabiljeziMobilniFokus('autofokus_okusaj', {
      partijaId: stanje.partijaId ?? undefined,
      turnToken: stanje.turnToken,
      detalj: razlog,
    });
    programskiFokusUnosaUTijeku = true;
    try {
      unosInput!.focus({ preventScroll: true });
    } finally {
      programskiFokusUnosaUTijeku = false;
    }
    if (document.activeElement === unosInput) {
      autofokusPoteza.biljeziDomFokus();
      zabiljeziMobilniFokus('autofokus_uspjeh', {
        partijaId: stanje.partijaId ?? undefined,
        turnToken: stanje.turnToken,
        activeJeUnos: true,
        detalj: `${razlog};dom-fokus,tipkovnica-os`,
      });
    } else {
      autofokusPoteza.potrosiRecovery();
      zabiljeziMobilniFokus('autofokus_neuspjeh', {
        partijaId: stanje.partijaId ?? undefined,
        turnToken: stanje.turnToken,
        activeJeUnos: false,
        detalj: `${razlog};recovery=${autofokusPoteza.preostaliRecovery()}`,
      });
      if (autofokusPoteza.preostaliRecovery() <= 0) autofokusPoteza.otkazi();
    }
  }

  function zakaziAutofokus(razlog: string) {
    queueMicrotask(() => {
      void tick().then(() => pokusajAutofokusSada(razlog));
    });
  }

  $effect(() => {
    resetirajPrviPotezCovjekaZaPartiju(stanje.partijaId);
  });

  $effect(() => {
    if (!jeNaPotezu || gameplayZavrsen) {
      porukaPoteza = null;
      odbijenaNepostojecaRijec = null;
      iskoristenaRijec = null;
      iskoristeniOblik = null;
      vlastitoImeRijec = null;
      posaljiOdbijen = false;
      if (odbijanjeGumbaTimeout) {
        clearTimeout(odbijanjeGumbaTimeout);
        odbijanjeGumbaTimeout = null;
      }
      // Privremeni flicker jeNaPotezu: zadrži ocekivano + namjerni/korisnik status za isti ključ.
      autofokusPoteza.otkazi();
      if (gameplayZavrsen) {
        korisnikJeFokusiraoUnos = false;
        ocekivaniAutofokusPartijaId = null;
        ocekivaniAutofokusTurnToken = null;
        if (zadnjiKljucOciscenogUnosa) oznaciPotezCovjekaZavrsen();
        zabiljeziMobilniFokus('terminal_otkaz', {
          partijaId: stanje.partijaId ?? undefined,
          gameplayZavrsen: true,
        });
      }
      // Reconnect/flicker čuva draft; nova vlastita partija/potez ga briše na svom novom ključu.
      // Mobilni unos više ne blur-a da bi spustio sistemsku tipkovnicu.
      if (potvrdenMobilni) {
        if (!imaAktivnogIgracaNaPotezu) {
          sakrijMobilnuGresku();
        }
        return;
      }
      if (mobilniZaslon()) {
        unosInput?.blur();
        queueMicrotask(() => osvjeziMobilniFokus?.());
      }
      return;
    }
    if (!prefiksRijeci || !stanje.partijaId || !stanje.turnToken) return;
    const kljucPoteza = kljucAutofokusaPoteza({
      partijaId: stanje.partijaId,
      turnToken: stanje.turnToken,
      prefiks: prefiksRijeci,
    });
    if (kljucPoteza === zadnjiKljucOciscenogUnosa) {
      // Isti turnToken nakon remounta / privremenog !jeNaPotezu — obnovi očekivano.
      ocekivaniAutofokusPartijaId = stanje.partijaId;
      ocekivaniAutofokusTurnToken = stanje.turnToken;
      autofokusPoteza.istiPotez(kljucPoteza);
      if (autofokusPoteza.trebaPokusaj() && potvrdenMobilni !== true) {
        zakaziAutofokus('isti-potez-remount');
      } else if (
        potvrdenMobilni !== true &&
        korisnikJeFokusiraoUnos &&
        !autofokusPoteza.namjernoZatvoren() &&
        trebaAutofokusPoteza()
      ) {
        // Remount nakon uspješnog fokusa: vrati tipkovnicu bez nove recovery petlje.
        queueMicrotask(() => {
          void tick().then(() => {
            if (!korisnikJeFokusiraoUnos || autofokusPoteza.namjernoZatvoren()) return;
            if (
              !smijePokusatiAutofokus({
                partijaId: stanje.partijaId,
                ocekivaniPartijaId: ocekivaniAutofokusPartijaId,
                turnToken: stanje.turnToken,
                ocekivaniTurnToken: ocekivaniAutofokusTurnToken,
                jeNaPotezu,
                jePocetniPrijelaz,
                gameplayZavrsen,
                namjernoZatvoren: false,
                input: unosInput,
              })
            ) {
              return;
            }
            unosInput?.focus({ preventScroll: true });
          });
        });
      }
      return;
    }
    if (zadnjiKljucOciscenogUnosa) oznaciPotezCovjekaZavrsen();
    zadnjiKljucOciscenogUnosa = kljucPoteza;
    // Novi vlastiti potez — invalidiraj draft identitet (monotoni bump, ne reset na 0).
    unosNastavkaRijeci = '';
    bumpDraftRev();
    sakrijMobilnuGresku();
    korisnikJeFokusiraoUnos = false;
    porukaPoteza = null;
    odbijenaNepostojecaRijec = null;
    iskoristenaRijec = null;
    iskoristeniOblik = null;
    vlastitoImeRijec = null;
    posaljiOdbijen = false;
    if (odbijanjeGumbaTimeout) {
      clearTimeout(odbijanjeGumbaTimeout);
      odbijanjeGumbaTimeout = null;
    }
    autofokusPoteza.noviPotez(kljucPoteza);
    ocekivaniAutofokusPartijaId = stanje.partijaId;
    ocekivaniAutofokusTurnToken = stanje.turnToken;
    zabiljeziMobilniFokus('autofokus_zahtjev', {
      partijaId: stanje.partijaId,
      turnToken: stanje.turnToken,
      detalj: 'novi-potez',
    });
    if (trebaAutofokusPoteza() && potvrdenMobilni !== true) {
      zakaziAutofokus('novi-potez');
    }
  });

  // Recovery kad input naknadno postane enabled / bindan (isti turnToken).
  $effect(() => {
    void vezaSpremna;
    void unosInput;
    void jeNaPotezu;
    void gameplayZavrsen;
    void jePocetniPrijelaz;
    void mobilniDijalogOtvoren;
    if (!autofokusPoteza.trebaPokusaj()) return;
    if (potvrdenMobilni === true) return;
    if (autofokusPoteza.preostaliRecovery() <= 0) return;
    zakaziAutofokus('recovery-reaktivno');
  });

  function vratiMobilniFokusAkoTreba() {
    if (potvrdenMobilni !== true || !mobilniFokusUhvacen || vracamFokusMobilnogUnosa) return;
    const input = unosInput;
    if (!input || document.activeElement === input) return;
    if (
      !trebaVratitiFokusMobilnogUnosa({
        dijalogOtvoren: mobilniDijalogOtvoren,
        napustaPartiju: napustanjeMobilnogFokusa,
        input,
        relatedTarget: null,
        aktivniElement: document.activeElement,
      })
    ) {
      return;
    }
    input.focus({ preventScroll: true });
  }

  function zakaziPovratakMobilnogFokusa(ciljKlika: EventTarget | null = null) {
    if (potvrdenMobilni !== true || napustanjeMobilnogFokusa) return;
    requestAnimationFrame(() => {
      const input = unosInput;
      if (
        !trebaVratitiFokusNakonVanjskogKlika({
          dijalogOtvoren: mobilniDijalogOtvoren,
          izbornikOtvoren: jeOtvorenIzbornikReakcija || izbornikPrijaveIgracaId != null,
          napustaPartiju: napustanjeMobilnogFokusa,
          input,
          aktivniElement: document.activeElement,
          ciljKlika,
        })
      ) {
        return;
      }
      input?.focus({ preventScroll: true });
      if (input && document.activeElement === input) mobilniFokusUhvacen = true;
    });
  }

  function naDodirMobilnogGameplaya(event: Event) {
    if (potvrdenMobilni !== true) return;
    const input = unosInput;
    if (!input || mobilniDijalogOtvoren || napustanjeMobilnogFokusa) return;
    if (jeLegitimanOdabirFokusa(event.target, input)) {
      if (event.type === 'click') zakaziPovratakMobilnogFokusa(event.target);
      return;
    }
    if (document.activeElement === input) {
      mobilniFokusUhvacen = true;
      return;
    }
    input.focus({ preventScroll: true });
    if (document.activeElement === input) mobilniFokusUhvacen = true;
  }

  function naPointerDownMobilnogHosta(event: PointerEvent) {
    const cilj = event.target;
    if (cilj instanceof Element && cilj.closest('input')) return;
    event.preventDefault();
  }

  function naPointerDownMobilnogXa(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    xPointerId = event.pointerId;
  }

  function naPointerUpMobilnogXa(event: PointerEvent) {
    const zapamceni = xPointerId;
    if (zapamceni === event.pointerId) xPointerId = null;
    const gumb = event.currentTarget;
    const unutar =
      gumb instanceof HTMLElement &&
      tockaJeUnutarPravokutnika(event.clientX, event.clientY, gumb.getBoundingClientRect());
    if (zapamceni === event.pointerId && event.button === 0) {
      aktivacijaXa = zapamtiAktivacijuPointera(aktivacijaXa, 'x', performance.now());
    }
    if (
      !smijeAktiviratiOtpustanjePointera({
        button: event.button,
        pointerId: event.pointerId,
        zapamceniPointerId: zapamceni,
        unutar,
        onemogucen: mobilniXOnemogucen || (gumb instanceof HTMLButtonElement && gumb.disabled),
      })
    ) {
      return;
    }
    posaljiNeZnam();
  }

  function naPrekidMobilnogXa(event: PointerEvent) {
    if (xPointerId !== event.pointerId) return;
    xPointerId = null;
    aktivacijaXa = zapamtiAktivacijuPointera(aktivacijaXa, 'x', performance.now());
  }

  function naAktivacijuMobilnogXa() {
    if (clickJeDuplikatPointera(aktivacijaXa, 'x', performance.now())) return;
    posaljiNeZnam();
  }

  $effect(() => {
    if (potvrdenMobilni !== true) return;
    const input = unosInput;
    if (!input || mobilniUlazniFokusZaInput === input) return;
    mobilniUlazniFokusZaInput = input;
    queueMicrotask(() => {
      void tick().then(() => {
        if (potvrdenMobilni !== true || unosInput !== input) return;
        if (mobilniDijalogOtvoren || napustanjeMobilnogFokusa) return;
        if (document.activeElement === input) {
          mobilniFokusUhvacen = true;
          return;
        }
        input.focus({ preventScroll: true });
        if (document.activeElement === input) mobilniFokusUhvacen = true;
      });
    });
  });

  onMount(() => {
    const naVidljivost = () => {
      if (document.visibilityState === 'visible') vratiMobilniFokusAkoTreba();
    };
    const naPrikazStranice = () => vratiMobilniFokusAkoTreba();
    const naIzgubljenFokus = (event: FocusEvent) => {
      if (potvrdenMobilni !== true || !mobilniFokusUhvacen) return;
      if (jeLegitimanOdabirFokusa(event.relatedTarget, unosInput)) return;
      requestAnimationFrame(() => {
        const aktivni = document.activeElement;
        if (aktivni && aktivni !== document.body) return;
        if (mobilniDijalogOtvoren || jeOtvorenIzbornikReakcija || izbornikPrijaveIgracaId != null) return;
        vratiMobilniFokusAkoTreba();
      });
    };
    document.addEventListener('visibilitychange', naVidljivost);
    window.addEventListener('pageshow', naPrikazStranice);
    document.addEventListener('focusout', naIzgubljenFokus);
    return () => {
      document.removeEventListener('visibilitychange', naVidljivost);
      window.removeEventListener('pageshow', naPrikazStranice);
      document.removeEventListener('focusout', naIzgubljenFokus);
    };
  });

  /** #222 C03: VisualViewport geometrija na gameplay hostu (samo potvrđen mobilni). */
  $effect(() => {
    const host = mobilniGameplayHost;
    if (!potvrdenMobilni || !host) {
      zadnjaMobilniViewportSnimka = null;
      if (host) primijeniMobilniViewportCss(host, null);
      return;
    }
    const pretplata = pretplatiMobilniViewport({
      host,
      naSnimku: (snimka) => {
        zadnjaMobilniViewportSnimka = snimka;
        primijeniMobilniViewportCss(host, snimka);
        if (dijalogOverlayEl) primijeniDijalogViewport(dijalogOverlayEl, snimka);
      },
    });
    return () => {
      pretplata.destroy();
      primijeniMobilniViewportCss(host, null);
    };
  });

  /** KT1: dijalog overlay prati istu VV geometriju (iznad tipkovnice). */
  $effect(() => {
    const overlay = dijalogOverlayEl;
    if (!overlay || !mobilniDijalogOtvoren) return;
    primijeniDijalogViewport(overlay, zadnjaMobilniViewportSnimka);
  });

  /** Sustavski Back: igra → dijalog (drugi Back ≠ Da); rezultati → naslovna (#192). Tipkovnica nije history. */
  type ZastitaPovijesti = 'nema' | 'igra' | 'rezultati';
  const KLJUC_ZASTITE = 'kaladontZastita';
  let zastitaPovijesti: ZastitaPovijesti = 'nema';
  /** Ruta za koju vrijedi zastitaPovijesti — reset pri promjeni ID-a unutar iste komponente. */
  let zastitaRutaId: string | undefined = undefined;
  let ignorirajSljedeciPopstate = false;

  function mobilniZaslon(): boolean {
    return typeof window !== 'undefined' && window.matchMedia('(max-width: 999px)').matches;
  }

  /** Aktivni sudionik (ne promatrač) — treba potvrdu napuštanja. */
  const aktivnoSudjelovanjeZaNapustanje = $derived(
    Boolean(
      stanje.partijaId &&
        stanje.partijaId === partijaId &&
        !stanje.kraj &&
        stanje.statusSpremanja === 'nije_zavrsena' &&
        !jeEliminiran,
    ),
  );

  /** Store drži drugu živu partiju — bez synca (ne prekida aktivni sync); izlazni UI. */
  const storeDrugaZivaPartija = $derived(
    Boolean(partijaId && stanje.partijaId && stanje.partijaId !== partijaId && !stanje.kraj),
  );

  /**
   * Store već kaže da su rezultati otkriveni za ovu rutu.
   * Lokalni `prikaziRezultate` može zaostati ako je countdown zaključan (untrack).
   */
  const rezultatiVecOtkriveni = $derived(
    Boolean(
      partijaId
      && stanje.kraj?.partijaId === partijaId
      && stanje.rezultatiPrikazaniPartijaId === partijaId,
    ),
  );

  const prikazRutePartije = $derived(
    odlukaPrikazaRutePartije({
      rutaPartijaId: partijaId,
      stanjePartijaId: stanje.partijaId,
      krajPartijaId: stanje.kraj?.partijaId ?? stanje.zavrsniPrijelaz?.partijaId,
      prikaziRezultate: prikaziRezultate || rezultatiVecOtkriveni,
      poznatoZavrsena: jePartijaPoznatoZavrsena(partijaId),
      partijaNedostupna: stanjeVeze.partijaNedostupna || storeDrugaZivaPartija,
    }),
  );
  const kontekstDijeljenjaPartije = $derived(
    jeTrening
      ? 'trening'
      : stanje.kraj?.jePrivatna || stanje.jePrivatna
        ? 'privatna'
        : 'javna',
  );
  const cekaPotezeZaDijeljenje = $derived(
    prikazRutePartije === 'rezultati'
      && !jeTutorial
      && !jeIzazov
      && Boolean(stanje.kraj)
      && ucitaniPoteziZaDijeljenjePartijaId !== partijaId,
  );
  const tekstDijeljenjaZavrsetka = $derived.by(() => {
    if (!stanje.kraj || jeTutorial || jeIzazov) return '';
    const ulaz = sastaviUlazDijeljenjaPartije({
      kontekst: kontekstDijeljenjaPartije,
      mod: stanje.kraj.mod ?? stanje.mod ?? 'cetiri_igraca',
      mojIgracId: stanje.mojIgracId,
      plasmani: stanje.kraj.plasmani,
      potezi: poteziZaDijeljenjePotpuni
        ? poteziZaDijeljenje
        : odaberiPotezeZaBrojanje(lokalniPoteziZaPrijavu, poteziZaDijeljenje),
    });
    if (!ulaz) return '';
    ulaz.brojRijeci = odaberiBrojRijeciZaDijeljenje(
      ulaz.brojRijeci,
      brojMojihRijeciZaDijeljenje,
      poteziZaDijeljenjePotpuni,
    );
    return tekstDijeljenjaPartije(ulaz);
  });
  const aktivnaFazaGameplaya = $derived(
    jeAktivnaFazaGameplaya({ prikazRutePartije, gameplayZavrsen }),
  );
  const lokalniNaPotezuZaIndikator = $derived(
    aktivnaFazaGameplaya && (jeNaPotezu || jaDokazujem),
  );
  const timerPojacanLokalnogAvatara = $derived(
    timerJePojacanNaLokalnomAvataru({
      aktivnaFaza: aktivnaFazaGameplaya,
      lokalniNaPotezu: lokalniNaPotezuZaIndikator,
      sjedaloJeLokalno: true,
    }),
  );
  const aktivniIgracIdZaPotez = $derived(stanje.dokaz?.autorId ?? stanje.naPotezuId);
  const botJeNaPotezu = $derived(
    izracunajBotRazmislja({
      aktivnaFaza:
        aktivnaFazaGameplaya &&
        Boolean(aktivniIgracIdZaPotez) &&
        !stanje.sustavBiraRijec &&
        !jePocetniPrijelaz &&
        !stanje.ponistenaPoruka,
      aktivniIgracJeBot: aktivniIgracJeBot({
        aktivniIgracId: aktivniIgracIdZaPotez,
        sjedala: stanje.sjedala,
      }),
    }),
  );
  const tekstCekanjaDesktop = $derived(
    tekstCekanjaPoteza({ botRazmislja: botJeNaPotezu, zadaniTekst: 'Čekaš red' }),
  );
  const tekstCekanjaMobilni = $derived(
    tekstCekanjaPoteza({ botRazmislja: botJeNaPotezu, zadaniTekst: 'Čekaš svoj red' }),
  );

  let firstTimeHintPartijaId = $state<string | null>(null);
  let lokalniPrihvatioRijecUPartiji = $state(false);
  let lokalniJeImaoPotezUPartiji = $state(false);
  let firstTimeHintUgasen = $state(false);
  let profilOsvjezenZaHintPartijaId = $state<string | null>(null);

  function procitajGasenjeFirstTimeHinta(id: string | null | undefined): boolean {
    if (!id || typeof sessionStorage === 'undefined') return false;
    try {
      return sessionStorage.getItem(kljucGasenjaFirstTimeHinta(id)) === '1';
    } catch {
      return false;
    }
  }

  function ugasiFirstTimeHint(id: string | null | undefined): void {
    firstTimeHintUgasen = true;
    if (!id || typeof sessionStorage === 'undefined') return;
    try {
      sessionStorage.setItem(kljucGasenjaFirstTimeHinta(id), '1');
    } catch {
      /* ignore */
    }
  }

  const prviLokalniPotezZavrsenBezRijeci = $derived(
    lokalniJeImaoPotezUPartiji &&
      !jeNaPotezu &&
      !jaDokazujem &&
      !lokalniPrihvatioRijecUPartiji,
  );
  const prikaziFirstTimeHint = $derived(
    smijePrikazatiFirstTimeHint({
      prikazRutePartije,
      gameplayZavrsen,
      kontekst: stanje.kontekst,
      profilSpreman: profilSpremanZaFirstTimeHint({
        status: stanjeProfila.status,
        potpun: stanjeProfila.potpun,
        osvjezenZaPartijaId: profilOsvjezenZaHintPartijaId,
        partijaId: stanje.partijaId,
      }),
      odigraneJavne: stanjeProfila.profil?.odigraneJavne,
      lokalniPrihvatioRijec: lokalniPrihvatioRijecUPartiji || firstTimeHintUgasen,
      prviLokalniPotezZavrsenBezRijeci,
      trazenaSlova: stanje.trazenaSlova,
    }),
  );
  const tekstHintaPrveBrzeIgre = $derived(
    stanje.trazenaSlova ? tekstFirstTimeHinta(stanje.trazenaSlova) : '',
  );
  let softFeedbackPanelOtvoren = $state(false);
  let softFeedbackPanelMontiran = $state(false);
  let profilOsvjezenZaSoftFeedbackPartijaId = $state<string | null>(null);
  const prikaziSoftFeedbackMrtvihSlova = $derived(
    smijePrikazatiSoftFeedbackMrtvihSlova({
      prikazRutePartije,
      kontekst: stanje.kontekst ?? stanje.kraj?.kontekst,
      profilSpreman: profilSpremanZaFirstTimeHint({
        status: stanjeProfila.status,
        potpun: stanjeProfila.potpun,
        osvjezenZaPartijaId: profilOsvjezenZaSoftFeedbackPartijaId,
        partijaId: stanje.partijaId,
      }),
      odigraneJavne: stanjeProfila.profil?.odigraneJavne,
      osobniRazlogMrtvihSlova,
    }),
  );

  async function otvoriPrijavuIzSoftFeedbacka(): Promise<void> {
    softFeedbackPanelMontiran = true;
    softFeedbackPanelOtvoren = true;
    if (!partijaId) return;
    void ucitajPotezeZaPrijavu(false);
    if (PanelPrijavaRijeciKomponenta) return;
    zavrsniChunkGreske = { ...zavrsniChunkGreske, panelRijeci: false };
    try {
      PanelPrijavaRijeciKomponenta = (await ucitajPanelPrijavaRijeci()) as DinamicnaKomponenta;
    } catch {
      zavrsniChunkGreske = { ...zavrsniChunkGreske, panelRijeci: true };
    }
  }

  $effect(() => {
    const id = stanje.partijaId;
    if (id === firstTimeHintPartijaId) return;
    firstTimeHintPartijaId = id;
    poteziZaDijeljenje = [];
    poteziZaDijeljenjePotpuni = false;
    obnoviBrojacMojihRijeci(id ?? undefined);
    if (id) ucitajPotezeZaDijeljenje(id);
    lokalniPrihvatioRijecUPartiji = false;
    lokalniJeImaoPotezUPartiji = false;
    firstTimeHintUgasen = procitajGasenjeFirstTimeHinta(id);
    profilOsvjezenZaHintPartijaId = null;
    profilOsvjezenZaSoftFeedbackPartijaId = null;
    softFeedbackPanelOtvoren = false;
    softFeedbackPanelMontiran = false;
  });

  $effect(() => {
    if (prikazRutePartije !== 'rezultati' || jeTutorial || jeIzazov) return;
    const id = partijaId;
    if (!id || !stanje.kraj) return;
    if (ucitaniPoteziZaDijeljenjePartijaId === id || ucitavanjeDijeljenjaPartijaId === id) return;
    // Jednom po partiji: popis se smije promijeniti bez novog GET-a.
    ucitavanjeDijeljenjaPartijaId = id;
    const zahtjev = ++ucitavanjeDijeljenjaZahtjev;
    untrack(() => {
      ucitajPotezeZaDijeljenje(id);
      if (brojMojihRijeciZaDijeljenje === null) ucitajBrojMojihRijeci(id);
      void ucitajPotezeZaPrijavu(false);
      void ucitajSvePotezeZaDijeljenje(id, 0, zahtjev)
        .catch(() => {
          if (partijaId === id && zahtjev === ucitavanjeDijeljenjaZahtjev) {
            poteziZaDijeljenjePotpuni = false;
          }
        })
        .finally(() => {
          if (zahtjev !== ucitavanjeDijeljenjaZahtjev) return;
          ucitavanjeDijeljenjaPartijaId = null;
          if (partijaId === id) ucitaniPoteziZaDijeljenjePartijaId = id;
        });
    });
  });

  $effect(() => {
    if (prikazRutePartije !== 'aktivna' && prikazRutePartije !== 'zavrsni_tijek') return;
    if (stanje.kontekst !== 'javna' && stanje.kraj?.kontekst !== 'javna') return;
    const id = stanje.partijaId;
    if (!id) return;
    let ziv = true;
    void (async () => {
      await osigurajProfil({ forsaj: true });
      if (!ziv || stanje.partijaId !== id) return;
      if (
        trebaPricekatiNaknadniProfilZaHint({
          status: stanjeProfila.status,
          potpun: stanjeProfila.potpun,
        })
      ) {
        await osigurajProfil();
      }
      if (!ziv || stanje.partijaId !== id) return;
      if (stanjeProfila.status === 'spreman' && stanjeProfila.potpun) {
        profilOsvjezenZaSoftFeedbackPartijaId = id;
      }
    })();
    return () => {
      ziv = false;
    };
  });

  $effect(() => {
    if (!aktivnaFazaGameplaya) return;
    if (stanje.kontekst !== 'javna') return;
    const id = stanje.partijaId;
    if (!id) return;
    let ziv = true;
    void (async () => {
      await osigurajProfil({ forsaj: true });
      if (!ziv || stanje.partijaId !== id) return;
      if (
        trebaPricekatiNaknadniProfilZaHint({
          status: stanjeProfila.status,
          potpun: stanjeProfila.potpun,
        })
      ) {
        await osigurajProfil();
      }
      if (!ziv || stanje.partijaId !== id) return;
      if (stanjeProfila.status === 'spreman' && stanjeProfila.potpun) {
        profilOsvjezenZaHintPartijaId = id;
      }
    })();
    return () => {
      ziv = false;
    };
  });

  $effect(() => {
    if (!aktivnaFazaGameplaya) return;
    if (jeNaPotezu || jaDokazujem) lokalniJeImaoPotezUPartiji = true;
    if (
      stanje.zadnjaRijecIgracId === stanje.mojIgracId &&
      stanje.zadnjaRijecVrsta === 'rijec'
    ) {
      lokalniPrihvatioRijecUPartiji = true;
    }
  });

  $effect(() => {
    if (!firstTimeHintUgasen && (lokalniPrihvatioRijecUPartiji || prviLokalniPotezZavrsenBezRijeci)) {
      ugasiFirstTimeHint(stanje.partijaId);
    }
  });

  let efemerniPartijaId: string | null = null;
  let efemerniOznakaPoteza = 0;
  let efemerniEliminacijeBazirane = false;
  let efemerniVidjeniKreditiEliminacije = new Set<string>();
  let efemerniZavrsetakId: string | null = null;
  let veteranZakljucanZaPartiju: string | null = null;
  let efemerniNajduziNiz = $state(0);
  let efemerniOdigranePrije = $state<number | null>(null);
  let efemerniOdigranePrijePouzdano = $state(false);
  let efemerniProfilOsvjezenZaPartijaId = $state<string | null>(null);

  $effect(() => {
    const id = stanje.partijaId;
    if (id === efemerniPartijaId) return;
    efemerniPartijaId = id;
    efemerniOznakaPoteza = stanje.oznakaPrihvacenogPoteza;
    efemerniEliminacijeBazirane = false;
    efemerniVidjeniKreditiEliminacije = new Set<string>();
    efemerniZavrsetakId = null;
    veteranZakljucanZaPartiju = null;
    efemerniNajduziNiz = 0;
    efemerniOdigranePrije = null;
    efemerniOdigranePrijePouzdano = false;
    efemerniProfilOsvjezenZaPartijaId = null;
    resetirajEfemerneToastoveZaPartiju();
  });

  $effect(() => {
    const id = stanje.partijaId;
    if (!id || jeTutorial) return;
    if ((stanje.kraj?.kontekst ?? stanje.kontekst) !== 'javna') return;
    let ziv = true;
    void (async () => {
      const spreman = await profilSpremanZaEfemernuSnimku(osigurajProfil, () => ({
        status: stanjeProfila.status,
        potpun: stanjeProfila.potpun,
      }));
      if (!ziv || stanje.partijaId !== id) return;
      if (spreman) {
        efemerniProfilOsvjezenZaPartijaId = id;
      }
    })();
    return () => {
      ziv = false;
    };
  });

  $effect(() => {
    if (!stanje.partijaId || jeTutorial) return;
    void osigurajProfil();
  });

  $effect(() => {
    const id = stanje.partijaId;
    if (!id) return;
    const storage = storageEfemernihToastova();
    const spremljeni = procitajKontekstCekanjaProfila(storage);
    const isti = spremljeni?.partijaId === id ? spremljeni : undefined;
    if (
      typeof stanje.kraj?.mojDnk?.odigrano === 'number' &&
      stanje.kraj.mojDnk.odigrano > 0
    ) {
      efemerniOdigranePrije = stanje.kraj.mojDnk.odigrano - 1;
      efemerniOdigranePrijePouzdano = true;
    } else if (
      efemerniProfilOsvjezenZaPartijaId === id &&
      stanjeProfila.potpun &&
      typeof stanjeProfila.profil?.odigraneJavne === 'number' &&
      stanje.statusSpremanja === 'nije_zavrsena' &&
      !gameplayZavrsen
    ) {
      efemerniOdigranePrije = stanjeProfila.profil.odigraneJavne;
      efemerniOdigranePrijePouzdano = true;
    } else if (efemerniOdigranePrije === null && typeof isti?.odigranePrije === 'number') {
      efemerniOdigranePrije = isti.odigranePrije;
      efemerniOdigranePrijePouzdano = isti.odigranePrijePouzdano === true;
    }
    if (
      spremljeni &&
      spremljeni.partijaId !== id &&
      procitajCekajuceProfilToastove(storage).length > 0
    ) {
      return;
    }
    const javna = (stanje.kraj?.kontekst ?? stanje.kontekst) === 'javna';
    const ja = (stanje.kraj?.plasmani ?? stanje.zavrsniPrijelaz?.plasmani)?.find(
      (p) => p.igracId === stanje.mojIgracId,
    );
    const prije = stanjePrijeIzDnkPrije(stanje.kraj?.mojDnk?.prije);
    postaviKontekstCekanjaProfila(
      spojiKontekstCekanjaProfila(isti, {
        partijaId: id,
        javna,
        zavrsena: gameplayZavrsen || stanje.statusSpremanja !== 'nije_zavrsena' || Boolean(stanje.kraj),
        pobjeda: ja?.plasman === 1,
        eliminacije: stanje.eliminacije.filter((elim) => elim.bodZa === stanje.mojIgracId).length,
        najduziNiz: efemerniNajduziNiz,
        odigranePrije: efemerniOdigranePrije ?? undefined,
        odigranePrijePouzdano: efemerniOdigranePrijePouzdano,
        odigranoNakon: stanje.kraj?.mojDnk?.odigrano,
        nizPrije: prije?.nizPrije,
        eliminacijePrije: prije?.eliminacijePrije,
      }),
    );
  });

  $effect(() => {
    const id = stanje.partijaId;
    if (!id || veteranZakljucanZaPartiju === id) return;
    if (stanjeProfila.status !== 'spreman' || !stanjeProfila.potpun) return;
    const javna = (stanje.kraj?.kontekst ?? stanje.kontekst) === 'javna';
    // Nakon kraja javne partije pričekaj mojDnk da kasni profil ne uračuna baš ovu partiju.
    if (javna && (gameplayZavrsen || stanje.statusSpremanja !== 'nije_zavrsena') && !stanje.kraj) {
      return;
    }
    const veteran = veteranIzProfila(stanjeProfila.profil, true);
    const ja = stanje.kraj?.plasmani.find((p) => p.igracId === stanje.mojIgracId);
    const prije = stanjePrijeIzDnkPrije(stanje.kraj?.mojDnk?.prije);
    postaviVeteranSnimku(
      stanjeProfila.profil,
      true,
      {
        ukljucenaUProfil: profilUkljucujeAktualnuJavnuPartiju({
          javna,
          odigraneJavne: veteran.odigraneJavne,
          odigranoNakonPartije: stanje.kraj?.mojDnk?.odigrano,
        }),
        pobjeda: ja?.plasman === 1,
        eliminacije: stanje.eliminacije.filter((elim) => elim.bodZa === stanje.mojIgracId).length,
        najduziNiz: efemerniNajduziNiz,
        nizPrije: prije?.nizPrije,
        eliminacijePrije: prije?.eliminacijePrije,
      },
      id,
    );
    veteranZakljucanZaPartiju = id;
  });

  $effect(() => {
    postaviBlokaduEfemernogToasta({
      firstTimeHint: prikaziFirstTimeHint,
      toastNagradeVidljiv: toastNagradeJeVidljiv(toastNagrade),
      uMobilnomFokusu,
      greskaVidljiva: mobilnaGreska != null,
      kriticnaVidljiva: vezaJeKriticna(stanjeVeze),
    });
  });

  $effect(() => {
    const id = stanje.partijaId;
    const oznaka = stanje.oznakaPrihvacenogPoteza;
    if (!id || id !== efemerniPartijaId) return;
    if (oznaka <= efemerniOznakaPoteza) return;
    efemerniOznakaPoteza = oznaka;
    untrack(() => {
      const mojPotez =
        stanje.zadnjaRijecIgracId === stanje.mojIgracId && stanje.zadnjaRijecVrsta === 'rijec';
      if (mojPotez) {
        efemerniNajduziNiz = Math.max(efemerniNajduziNiz, stanje.trenutniStreak);
      }
      zabiljeziEfemerniPrihvat({
        kontekst: stanje.kontekst,
        mojPotez,
        streak: stanje.trenutniStreak,
      });
    });
  });

  $effect(() => {
    const id = stanje.partijaId;
    const eliminacije = stanje.eliminacije;
    const broj = eliminacije.length;
    const verzija = stanje.verzijaStanja;
    const krediti = eliminacije.map((elim) => `${kljucEliminacijeZaEfemerni(elim)}:${elim.bodZa ?? ''}`).join('|');
    void krediti;
    if (!id || id !== efemerniPartijaId) return;
    if (!efemerniEliminacijeBazirane) {
      if (verzija <= 0 && broj === 0) return;
      efemerniEliminacijeBazirane = true;
      for (const elim of eliminacije) {
        if (elim.bodZa) efemerniVidjeniKreditiEliminacije.add(kljucEliminacijeZaEfemerni(elim));
      }
      return;
    }
    untrack(() => {
      for (const elim of eliminacije) {
        if (elim.bodZa !== stanje.mojIgracId) continue;
        const kljuc = kljucEliminacijeZaEfemerni(elim);
        if (efemerniVidjeniKreditiEliminacije.has(kljuc)) continue;
        efemerniVidjeniKreditiEliminacije.add(kljuc);
        zabiljeziEfemernuEliminaciju({
          kontekst: stanje.kontekst,
          bodZa: elim.bodZa,
          mojIgracId: stanje.mojIgracId,
        });
      }
    });
  });

  $effect(() => {
    if (prikazRutePartije !== 'rezultati' || !stanje.kraj || !stanje.partijaId) return;
    if (efemerniZavrsetakId === stanje.partijaId) return;
    efemerniZavrsetakId = stanje.partijaId;
    untrack(() => {
      const ja = stanje.kraj?.plasmani.find((p) => p.igracId === stanje.mojIgracId);
      zabiljeziEfemerniZavrsetak({
        kontekst: stanje.kraj?.kontekst ?? stanje.kontekst,
        uzivo: pobjedaToastDozvoljen,
        pobjeda: ja?.plasman === 1,
        odigranoJavno: stanje.kraj?.mojDnk?.odigrano,
      });
    });
  });

  /** C07: reaktivni kriterij za markup / lokalne effecte (bez drugog gameplay storea). */
  const potiskivanjeProlaznih = $derived(
    trebaPotiskivanjeProlaznihEfekata({
      potvrdenMobilni,
      prikazRutePartije,
    }),
  );

  $effect(() => {
    if (prikazRutePartije === 'aktivna' || prikazRutePartije === 'zavrsni_tijek') {
      pobjedaToastDozvoljen = true;
    }
  });

  $effect(() => {
    const id = stanje.partijaId;
    const verzija = stanje.verzijaStanja;
    const eliminacije = stanje.eliminacije;
    const ja = stanje.mojIgracId;
    if (!id || verzija <= 0 || !ja) return;
    untrack(() => {
      const prvaSnimka = baziranoZaPartiju !== id;
      const cekajuci = procitajCekajuceToastove(storageToastova(), id);
      const odluka = odluciPrikazEliminacija({
        jaSam: ja,
        eliminacije: eliminacije.map(kreditIzEliminacije),
        vidjeno: vidjeniTrajniToastovi,
        prvaSnimka,
        cekajuci,
      });
      if (prvaSnimka) baziranoZaPartiju = id;
      const tihi = prvaSnimka ? odluka.kljucevi.filter((kljuc) => !cekajuci.has(kljuc)) : [];
      for (const kljuc of tihi) zapamtiTrajniToast(id, kljuc);
      if (odluka.retci.length === 0) return;
      const ekranGotov = prikazRutePartije === 'rezultati' || prikazRutePartije === 'zavrsena_info';
      if (ekranGotov || id !== stanje.partijaId) {
        ukloniCekajuceToastove(storageToastova(), id, odluka.kljucevi);
        return;
      }
      const cekaIzaGreske = potvrdenMobilni === true && mobilnaGreska != null;
      const kljuceviZaPrikaz = odluka.kljucevi.filter((kljuc) => !tihi.includes(kljuc));
      if (cekaIzaGreske) {
        for (const kljuc of kljuceviZaPrikaz) vidjeniTrajniToastovi.add(kljuc);
        zapamtiCekajuceToastove(storageToastova(), id, kljuceviZaPrikaz);
      } else {
        for (const kljuc of odluka.kljucevi) zapamtiTrajniToast(id, kljuc);
        ukloniCekajuceToastove(storageToastova(), id, odluka.kljucevi);
      }
      staviTrajnuURedIliPrikazi(
        id,
        kljuceviZaPrikaz.at(-1) ?? id,
        { retci: odluka.retci },
        kljuceviZaPrikaz,
      );
    });
  });

  $effect(() => {
    const kraj = stanje.kraj;
    const id = stanje.partijaId;
    if (!kraj || !id || kraj.partijaId !== id) return;
    const redak = redakToastaPobjede(xpPobjedeIzStavki(kraj.mojeIskustvo?.stavke));
    untrack(() => {
      if (!redak) return;
      const kljuc = kljucToastaPobjede(id);
      if (vidjeniTrajniToastovi.has(kljuc)) return;
      const ekranGotov = prikazRutePartije === 'rezultati' || prikazRutePartije === 'zavrsena_info';
      if (ekranGotov || id !== stanje.partijaId) return;
      zapamtiTrajniToast(id, kljuc);
      if (!pobjedaToastDozvoljen) return;
      const cekani = redCekanjaToasta?.partijaId === id ? redCekanjaToasta : null;
      const sadrzaj = spojiPobjeduSRedomCekanja(cekani, id, { retci: [redak] });
      redCekanjaToasta = null;
      for (const cekaniKljuc of cekani?.kljucevi ?? []) zapamtiTrajniToast(id, cekaniKljuc);
      ukloniCekajuceToastove(storageToastova(), id, cekani?.kljucevi ?? []);
      prikaziTrajnuNagradu(sadrzaj, kljuc);
    });
  });

  $effect(() => {
    const id = stanje.partijaId ?? null;
    const partijaZavrsena = prikazRutePartije === 'rezultati' || prikazRutePartije === 'zavrsena_info';
    const greskaVidljiva = potvrdenMobilni === true && mobilnaGreska != null;
    const red = redCekanjaToasta;
    const korak = korakRedaCekanjaToasta({
      red,
      partijaId: id,
      partijaZavrsena,
      greskaVidljiva,
    });
    if (korak.red === red && !korak.prikazi) return;
    untrack(() => {
      redCekanjaToasta = korak.red;
      if (korak.prikazi) {
        const kljucevi = korak.prikazi.kljucevi ?? [korak.prikazi.dogadajId];
        for (const kljuc of kljucevi) zapamtiTrajniToast(korak.prikazi.partijaId, kljuc);
        ukloniCekajuceToastove(storageToastova(), korak.prikazi.partijaId, kljucevi);
        prikaziTrajnuNagradu(korak.prikazi.sadrzaj, korak.prikazi.dogadajId);
      } else if (red && !korak.red) {
        ukloniCekajuceToastove(storageToastova(), red.partijaId, red.kljucevi ?? [red.dogadajId]);
      }
    });
  });

  /** C07: sync flaga tek kad su breakpoint i faza poznati; hold ostaje do tada. */
  let prethodnoPotiskivanjeProlaznih = false;
  let tokenPotiskivanjaGen: number | null = null;
  let tokenPotiskivanjaPartijaId: string | null = null;
  $effect(() => {
    const id = partijaId ?? null;
    if (
      !smijePotvrditiKontekstProlaznihEfekata({
        potvrdenMobilni,
        prikazRutePartije,
      })
    ) {
      return;
    }
    const aktivan = trebaPotiskivanjeProlaznihEfekata({
      potvrdenMobilni,
      prikazRutePartije,
    });
    // Slušatelji (npr. red dostignuća) čitaju i pišu vlastiti $state — bez untracka effect
    // postaje ovisan o tome i vrti se u beskonačnoj petlji (effect_update_depth_exceeded).
    const { gen } = untrack(() =>
      postaviPotiskivanjeProlaznihEfekata({ aktivan, partijaId: id }),
    );
    tokenPotiskivanjaGen = gen;
    tokenPotiskivanjaPartijaId = id;
    const bioAktivan = prethodnoPotiskivanjeProlaznih;
    prethodnoPotiskivanjeProlaznih = aktivan;
    if (aktivan && !bioAktivan) {
      untrack(() => {
        const bezProlaznihRedaka = primijeniPotiskivanjeNaToastNagrade(toastNagrade, true);
        if (bezProlaznihRedaka !== toastNagrade) primijeniToastNagrade(bezProlaznihRedaka);
        ocistiGameplayKonfete();
        zatvoriIzbornikReakcija();
        reakcije = [];
        for (const timeoutId of reakcijeBubbleTimeoutIds) clearTimeout(timeoutId);
        reakcijeBubbleTimeoutIds.clear();
        if (reakcijeCooldownTimeoutId !== null) {
          clearTimeout(reakcijeCooldownTimeoutId);
          reakcijeCooldownTimeoutId = null;
        }
        reakcijeOnemogucene = false;
        if (id) preuzmiPendingReakcije(id);
      });
    }
    return () => {
      // Effect re-run: samo vlasnički invalidiraj — ne odbacuj desktop red.
      invalidirajPotiskivanjeProlaznihEfekata({ gen, partijaId: id });
    };
  });

  /**
   * Cold-open uz prazan store ili završeni ostatak; živa druga partija ide u izlazni UI.
   * Pri promjeni rute očisti naslijeđeni partijaNedostupna.
   */
  let coldOpenSyncRutaId: string | null = null;
  let prethodnaRutaZaNedostupnost: string | undefined;

  $effect(() => {
    const rutaId = partijaId;
    if (prethodnaRutaZaNedostupnost !== rutaId) {
      prethodnaRutaZaNedostupnost = rutaId;
      coldOpenSyncRutaId = null;
      if (stanjeVeze.partijaNedostupna) oznaciPartijuDostupnom();
    }
  });

  $effect(() => {
    const rutaId = partijaId;
    if (!rutaId) return;
    if (prikazRutePartije !== 'nepoznato') return;
    // Živa druga partija: ne syncaj (storeDrugaZivaPartija već diže izlazni UI).
    if (stanje.partijaId && !stanje.kraj) return;
    if (stanjeVeze.stanje !== 'spremno' && stanjeVeze.stanje !== 'nepoznato') return;
    if (!dohvatiSocket()?.connected) return;
    if (coldOpenSyncRutaId === rutaId) return;
    coldOpenSyncRutaId = rutaId;
    zatraziSinkronizacijuRutePartije(rutaId);
  });

  // #208 D: povijesni ulazak + sync potvrdi završenu/nedostupnu → naslovnica (ne interstitial).
  $effect(() => {
    const rutaId = partijaId;
    if (!rutaId || !jeUlazPartijePopstate(rutaId)) return;
    if (prikazRutePartije !== 'zavrsena_info') return;
    potrosiUlazPartijePopstate(rutaId);
    oznaciPartijuZavrsenom(rutaId);
    void goto('/', { replaceState: true });
  });

  const stagingOkruzenje = $derived($page.data.okruzenje === 'staging');
  const brojAktivnihIgraca = $derived(
    stanje.sjedala.filter((s) => !stanje.eliminacije.some((e) => e.igracId === s.igracId)).length,
  );
  const tekstNajavePrvog = $derived.by(() => {
    const igracId = stanje.sljedeciNaPotezuId;
    if (!igracId) return null;
    if (!igracAktivanZaNajavu(igracId, stanje.eliminacije.map((e) => e.igracId))) return null;
    if (
      !trebaPrikazatiNajavuPrvogIgraca({
        okruzenje: String($page.data.okruzenje ?? 'production'),
        brojAktivnih: brojAktivnihIgraca,
        zavrsena: Boolean(stanje.kraj) || stanje.statusSpremanja !== 'nije_zavrsena',
      })
    ) {
      return null;
    }
    const sjedalo = stanje.sjedala.find((s) => s.igracId === igracId);
    const nadimak = sjedalo
      ? (prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak))
      : imeIgraca(igracId);
    return tekstNajavePrvogIgraca({
      igracId,
      mojIgracId: stanje.mojIgracId,
      nadimak,
    });
  });
  /** „Tko igra prvi” samo na početku izazova i treninga, ne usred javne runde. */
  const tekstNajaveNaPocetku = $derived(
    (jeIzazov || jeTrening) && jePocetnoOdbrojavanje ? tekstNajavePrvog : null,
  );
  const botDebugKontekstOk = $derived(
    stanje.kontekst === 'javna' || stanje.kontekst === 'trening' || stanje.kontekst === 'izazov' || stanje.kontekst === 'tutorial',
  );
  let botDebugDesktop = $state(false);
  const botDebugVidljiv = $derived(
    stagingOkruzenje && botDebugDesktop && botDebugKontekstOk && !stanje.kraj,
  );

  // Dinamički chunkovi završnog ekrana / dekoracije — props se ne tipiziraju strogo.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type DinamicnaKomponenta = Component<any>;

  let KonfetiKomponenta = $state<DinamicnaKomponenta | null>(null);
  let RezultatIzazovaKomponenta = $state<DinamicnaKomponenta | null>(null);
  let IskustvoPartijeKomponenta = $state<DinamicnaKomponenta | null>(null);
  let NapredakMisijaKomponenta = $state<DinamicnaKomponenta | null>(null);
  let KaladontDnkKomponenta = $state<DinamicnaKomponenta | null>(null);
  let PanelPrijavaRijeciKomponenta = $state<DinamicnaKomponenta | null>(null);
  let PanelPrijavaIgracaKomponenta = $state<DinamicnaKomponenta | null>(null);
  let BotDebugPanelKomponenta = $state<DinamicnaKomponenta | null>(null);
  let botDebugUcitavanje = $state(false);
  let panelIgracaUcitavanje = $state(false);
  let zavrsniChunkGreske = $state<Partial<Record<ZavrsniChunk, boolean>>>({});
  let zavrsniChunkUcitavanje = $state(false);

  function naBotDebugZapis(zapis: BotDebugZapis): void {
    if (zapis.partijaId !== partijaId) return;
    dodajBotDebugZapis(zapis);
  }

  function osigurajBotDebugPretplatu(): void {
    if (!botDebugVidljiv || !partijaId || botDebugPretplacen()) return;
    const socket = dohvatiSocket();
    socket.emit('bot:debug:pretplati', { partijaId });
    postaviBotDebugPretplacen(true);
  }

  async function otvoriBotDebugPanel(): Promise<void> {
    if (!botDebugVidljiv || botDebugUcitavanje) return;
    botDebugUcitavanje = true;
    try {
      BotDebugPanelKomponenta = (await ucitajBotDebugPanel()) as DinamicnaKomponenta;
      postaviBotDebugOtvoren(true);
    } catch {
      // Staging alat — tihi pad ne smije ometati partiju.
    } finally {
      botDebugUcitavanje = false;
    }
  }

  async function otvoriPanelPrijavaIgraca(): Promise<void> {
    if (PanelPrijavaIgracaKomponenta || panelIgracaUcitavanje) return;
    panelIgracaUcitavanje = true;
    try {
      PanelPrijavaIgracaKomponenta = (await ucitajPanelPrijavaIgraca()) as DinamicnaKomponenta;
      zavrsniChunkGreske = { ...zavrsniChunkGreske, panelIgraca: false };
    } catch {
      zavrsniChunkGreske = { ...zavrsniChunkGreske, panelIgraca: true };
    } finally {
      panelIgracaUcitavanje = false;
    }
  }

  function primijeniZavrsneRezultate(rezultati: RezultatZavrsnogChunka[]): void {
    const greske = { ...zavrsniChunkGreske };
    for (const rezultat of rezultati) {
      if (rezultat.komponenta) {
        const komponenta = rezultat.komponenta as DinamicnaKomponenta;
        switch (rezultat.chunk) {
          case 'rezultatIzazova':
            RezultatIzazovaKomponenta = komponenta;
            break;
          case 'iskustvo':
            IskustvoPartijeKomponenta = komponenta;
            break;
          case 'misije':
            NapredakMisijaKomponenta = komponenta;
            break;
          case 'dnk':
            KaladontDnkKomponenta = komponenta;
            break;
          case 'panelRijeci':
            PanelPrijavaRijeciKomponenta = komponenta;
            break;
          case 'panelIgraca':
            PanelPrijavaIgracaKomponenta = komponenta;
            break;
        }
        greske[rezultat.chunk] = false;
      } else if (rezultat.greska) {
        greske[rezultat.chunk] = true;
      }
    }
    zavrsniChunkGreske = greske;
  }

  function ulazZavrsnihChunkova(predvidanje: boolean) {
    const kraj = stanje.kraj;
    return {
      kontekst: kraj?.kontekst ?? stanje.kontekst,
      imaXp: Boolean(kraj?.mojeIskustvo || kraj?.ukupnoIskustvo),
      imaMisije: Boolean(kraj?.promjeneMisija && kraj.promjeneMisija.length > 0),
      imaDnk: Boolean(kraj?.mojDnk),
      imaIgraceZaPrijavu: igraciZaPrijavu.length > 0,
      predvidanje,
    };
  }

  async function ucitajOdabraneZavrsneChunkove(predvidanje: boolean, otkazano: () => boolean): Promise<void> {
    const ulaz = ulazZavrsnihChunkova(predvidanje);
    const chunkovi = odaberiZavrsneChunkove(ulaz);
    if (chunkovi.size === 0) return;
    zavrsniChunkUcitavanje = true;
    try {
      const rezultati = await ucitajZavrsneChunkove(chunkovi, { retry: 2 });
      if (otkazano()) return;
      primijeniZavrsneRezultate(rezultati);
    } finally {
      if (!otkazano()) zavrsniChunkUcitavanje = false;
    }
  }

  async function ponoviKriticneZavrsneChunkove(): Promise<void> {
    const ulaz = ulazZavrsnihChunkova(false);
    const kriticni = [...kriticniZavrsniChunkovi(ulaz)].filter((chunk) => {
      if (chunk === 'rezultatIzazova') return !RezultatIzazovaKomponenta;
      if (chunk === 'iskustvo') return !IskustvoPartijeKomponenta;
      if (chunk === 'panelRijeci') return !PanelPrijavaRijeciKomponenta;
      return false;
    });
    if (kriticni.length === 0) return;
    zavrsniChunkUcitavanje = true;
    try {
      const rezultati = await ucitajZavrsneChunkove(kriticni, { retry: 2 });
      primijeniZavrsneRezultate(rezultati);
    } finally {
      zavrsniChunkUcitavanje = false;
    }
  }

  $effect(() => {
    if (potvrdenMobilni === true || !partijaId || PanelPrijavaRijeciKomponenta) return;
    if (prikazRutePartije !== 'aktivna' && prikazRutePartije !== 'zavrsni_tijek') return;
    let otkazano = false;
    void ucitajPanelPrijavaRijeci()
      .then((komponenta) => {
        if (!otkazano) PanelPrijavaRijeciKomponenta = komponenta as DinamicnaKomponenta;
      })
      .catch(() => {
        if (!otkazano) zavrsniChunkGreske = { ...zavrsniChunkGreske, panelRijeci: true };
      });
    return () => {
      otkazano = true;
    };
  });

  $effect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1000px)');
    const osvjezi = () => {
      botDebugDesktop = mq.matches;
    };
    osvjezi();
    mq.addEventListener('change', osvjezi);
    return () => mq.removeEventListener('change', osvjezi);
  });

  // #222 C02: potvrdi mobilni breakpoint (null do prvog matchMedia).
  $effect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 999px)');
    const osvjezi = () => {
      const mobilni = mq.matches;
      // Prelazak na desktop — sakrij mobilni popup (ne replay).
      if (potvrdenMobilni === true && !mobilni) sakrijMobilnuGresku();
      potvrdenMobilni = mobilni;
    };
    osvjezi();
    mq.addEventListener('change', osvjezi);
    return () => mq.removeEventListener('change', osvjezi);
  });

  // #222 C04: povratak iz pozadine — sakrij istekli popup; progress od preostalog vremena.
  $effect(() => {
    if (typeof document === 'undefined') return;
    const naVidljivost = () => {
      if (document.visibilityState !== 'visible') return;
      const sada = Date.now();
      mobilnaGreskaSadaMs = sada;
      const sljedece = odlukaNakonPovratkaAplikacije({
        trenutna: mobilnaGreska,
        sadaMs: sada,
      });
      mobilnaGreska = sljedece;
      if (sljedece) mobilnaGreskaProgressKljuc = sada;
    };
    document.addEventListener('visibilitychange', naVidljivost);
    return () => document.removeEventListener('visibilitychange', naVidljivost);
  });

  $effect(() => {
    if (!botDebugVidljiv) return;
    const socket = dohvatiSocket();
    socket.on('bot:debug:zapis', naBotDebugZapis);
    return () => {
      socket.off('bot:debug:zapis', naBotDebugZapis);
    };
  });

  $effect(() => {
    if (botDebugOtvoren() && botDebugVidljiv) osigurajBotDebugPretplatu();
  });

  $effect(() => {
    // Nova partija / izlaz — očisti lokalne zapise i otkaži pretplatu.
    const id = partijaId;
    return () => {
      if (!id) return;
      if (botDebugPretplacen()) {
        try {
          dohvatiSocket().emit('bot:debug:otkazi', { partijaId: id });
        } catch {
          // ignore
        }
      }
      resetirajBotDebugZaPartiju();
    };
  });

  let ucitavanjeGeneracija = 0;
  let konfetiPokrenutZaPartiju: string | null = null;
  let zavrsniPreloadPokrenutZaPartiju: string | null = null;
  let zadnjiPartijaIdZaUcitavanje: string | null = null;
  let aktivniZavrsniIdleId: number | null = null;

  const idleCallback =
    typeof requestIdleCallback === 'function'
      ? requestIdleCallback
      : (cb: () => void) => window.setTimeout(cb, 400);
  const cancelIdleCallbackFn =
    typeof cancelIdleCallback === 'function'
      ? cancelIdleCallback
      : (handle: number) => clearTimeout(handle);

  // Samo mount marker — teški chunkovi (konfeti/završni) kreću nakon runda≥1 ili kraja.
  onMount(() => {
    inicijalizirajDijagnostikuMobilnogFokusa({ okruzenje: $page.data.okruzenje });
    if (dijagnostikaAktivna()) {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'route_mount',
        partijaId: partijaId || undefined,
        putanja: `/partija/${partijaId}`,
        faza: stanje.runda === 0 ? 'pocetak' : 'nepoznato',
        deadlineIso: stanje.pocetakPartijeIso ?? stanje.istekIzboraIso ?? undefined,
      });
    }
    return () => {
      if (aktivniZavrsniIdleId !== null) {
        cancelIdleCallbackFn(aktivniZavrsniIdleId);
        aktivniZavrsniIdleId = null;
      }
      ucitavanjeGeneracija += 1;
      oslobodiNavigacijuPartije(partijaId || undefined);
      // Remount/reconnect tijekom pripreme smije ponovno poslati partija:spreman.
      oslobodiPripremuPocetka(partijaId || undefined);
    };
  });

  // Promjena partije / unmount → poništi stale async rezultate.
  $effect(() => {
    const id = partijaId || null;
    if (id === zadnjiPartijaIdZaUcitavanje) return;
    if (aktivniZavrsniIdleId !== null) {
      cancelIdleCallbackFn(aktivniZavrsniIdleId);
      aktivniZavrsniIdleId = null;
    }
    if (zadnjiPartijaIdZaUcitavanje) {
      oslobodiNavigacijuPartije(zadnjiPartijaIdZaUcitavanje);
    }
    zadnjiPartijaIdZaUcitavanje = id;
    ucitavanjeGeneracija += 1;
    konfetiPokrenutZaPartiju = null;
    zavrsniPreloadPokrenutZaPartiju = null;
  });

  // Odgođeno: konfeti + prediktivni završni chunkovi nakon stabilne prve runde (kraj = fallback).
  $effect(() => {
    const id = partijaId;
    if (!id) return;
    const stanjePartijaId = stanje.partijaId;
    // Zastarjeli snapshot / uzastopni izazov: ne učitavaj za tuđu partiju.
    if (stanjePartijaId && stanjePartijaId !== id) return;
    if (stanje.kraj?.partijaId && stanje.kraj.partijaId !== id) return;
    const imaKraj = Boolean(stanje.kraj);
    const aktivnaRunda = stanje.runda >= 1 && !imaKraj;
    if (!aktivnaRunda && !imaKraj) return;

    const trebaKonfeti = !KonfetiKomponenta && konfetiPokrenutZaPartiju !== id;
    const trebaPredvidanje = aktivnaRunda && zavrsniPreloadPokrenutZaPartiju !== id;
    if (!trebaKonfeti && !trebaPredvidanje) return;

    const generacija = ucitavanjeGeneracija;
    const smije = () =>
      smijePrimijenitiUcitavanjePartije({
        generacija,
        aktivnaGeneracija: ucitavanjeGeneracija,
        ucitavanjePartijaId: id,
        rutaPartijaId: partijaId,
        stanjePartijaId: stanje.partijaId,
      });

    if (trebaKonfeti) {
      konfetiPokrenutZaPartiju = id;
      if (dijagnostikaAktivna()) {
        try {
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'preload',
            partijaId: id,
            detalj: 'konfeti_scheduled',
          });
        } catch {
          /* ignore */
        }
      }
      const tKonfeti0 = dijagnostikaAktivna() ? performance.now() : 0;
      // Retry + kasniji kraj-fallback (reset zastavice) — ne gubi prikaziKonfeti* zastavice.
      void ucitajSRetryjem(() => ucitajKonfeti(), 3)
        .then((k) => {
          if (!smije()) return;
          KonfetiKomponenta = k as DinamicnaKomponenta;
          if (dijagnostikaAktivna()) {
            try {
              zabiljeziKlijentskoOdbrojavanje({
                dogadaj: 'preload',
                partijaId: id,
                detalj: 'konfeti_ok',
                durationMs: Math.round(performance.now() - tKonfeti0),
              });
            } catch {
              /* ignore */
            }
          }
        })
        .catch(() => {
          if (!smije()) return;
          // Omogući ponovni pokušaj na rubu kraja / sljedećem okidaču.
          if (konfetiPokrenutZaPartiju === id) konfetiPokrenutZaPartiju = null;
          if (dijagnostikaAktivna()) {
            try {
              zabiljeziKlijentskoOdbrojavanje({
                dogadaj: 'preload',
                partijaId: id,
                detalj: 'konfeti_fail',
              });
            } catch {
              /* ignore */
            }
          }
        });
    }

    if (trebaPredvidanje) {
      zavrsniPreloadPokrenutZaPartiju = id;
      if (dijagnostikaAktivna()) {
        try {
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'preload',
            partijaId: id,
            detalj: 'zavrsni_chunk_scheduled',
          });
        } catch {
          /* ignore */
        }
      }
      aktivniZavrsniIdleId = idleCallback(() => {
        aktivniZavrsniIdleId = null;
        if (!smije()) return;
        if (dijagnostikaAktivna()) {
          try {
            zabiljeziKlijentskoOdbrojavanje({
              dogadaj: 'preload',
              partijaId: id,
              detalj: 'zavrsni_chunk_load_start',
            });
          } catch {
            /* ignore */
          }
        }
        const tChunk0 = dijagnostikaAktivna() ? performance.now() : 0;
        void pripremiZavrsniEkranPartije(ulazZavrsnihChunkova(true))
          .then((rezultati) => {
            if (smije()) primijeniZavrsneRezultate(rezultati);
            if (dijagnostikaAktivna()) {
              try {
                zabiljeziKlijentskoOdbrojavanje({
                  dogadaj: 'preload',
                  partijaId: id,
                  detalj: 'zavrsni_chunk_load_end',
                  durationMs: Math.round(performance.now() - tChunk0),
                });
              } catch {
                /* ignore */
              }
            }
          })
          .catch(() => {
            if (smije() && zavrsniPreloadPokrenutZaPartiju === id) {
              zavrsniPreloadPokrenutZaPartiju = null;
            }
          });
      }) as number;
    }
  });

  // Čim postoji kraj — učitaj mode-aware chunkove tijekom odgode prikaza (+ konfeti fallback gore).
  $effect(() => {
    const kraj = stanje.kraj;
    if (!kraj) return;
    if (partijaId && kraj.partijaId !== partijaId) return;
    if (stanje.partijaId && kraj.partijaId !== stanje.partijaId) return;
    zagrijKrajZvukove();
    let otkazano = false;
    void ucitajOdabraneZavrsneChunkove(false, () => otkazano).catch(() => {});
    return () => {
      otkazano = true;
    };
  });

  function osigurajZastituPovijesti(
    razina: Exclude<ZastitaPovijesti, 'nema'>,
    opcije?: { sviZasloni?: boolean },
  ) {
    if (typeof history === 'undefined') return;
    // 'igra' entry samo uz zaključani mobilni path — ne trenutni breakpoint.
    if (!opcije?.sviZasloni && potvrdenMobilni !== true) return;
    if (zastitaPovijesti === razina) return;
    // SvelteKit pushState — ne dirati history.pushState (kvari router state).
    pushState('', { [KLJUC_ZASTITE]: razina });
    zastitaPovijesti = razina;
  }

  function naPopstateZastite() {
    const kodSobe = stanje.kraj?.kodSobe ?? stanje.kodSobe;
    const privatnaSoba = Boolean(
      (stanje.kraj?.jePrivatna || stanje.jePrivatna) && kodSobe,
    );
    const odluka = odlukaPopstateIgre({
      ignorirajSljedeci: ignorirajSljedeciPopstate || odlazakNakonZavrsetkaUTijeku,
      zastitaRutaId,
      aktualnaRutaId: partijaId,
      zastita: zastitaPovijesti,
      napustiDijalogOtvoren: napustiDijalog,
      rezultatiPregled:
        zastitaPovijesti === 'rezultati' ||
        (prikaziRezultate && stanje.kraj?.partijaId === partijaId),
      privatnaSoba,
    });
    if (ignorirajSljedeciPopstate) ignorirajSljedeciPopstate = false;
    if (odluka === 'ignoriraj') {
      if (zastitaRutaId !== partijaId) zastitaPovijesti = 'nema';
      return;
    }
    if (odluka === 'rezultati_naslovnica') {
      zastitaPovijesti = 'nema';
      napustiNakonZavrsetkaNaNaslovnu();
      return;
    }
    if (odluka === 'rezultati_privatna_soba') {
      zastitaPovijesti = 'nema';
      // Ostaje član sobe: napustiNakonZavrsetkaNaPutanju šalje soba:izadji samo
      // kad odredište nije isti lobby.
      napustiNakonZavrsetkaNaPutanju(kodSobe ? `/soba/${kodSobe}` : '/');
      return;
    }
    // Leave dijalog samo na zaključanom mobilnom pathu (ne matchMedia resize).
    if (potvrdenMobilni !== true) return;
    // KT1: prije pushState potvrdi aktualnu partiju i aktivno sudjelovanje.
    const aktivnaIgra =
      !!stanje.partijaId &&
      stanje.partijaId === partijaId &&
      !stanje.kraj &&
      stanje.statusSpremanja === 'nije_zavrsena' &&
      !jeEliminiran;
    if (!aktivnaIgra) {
      zastitaPovijesti = 'nema';
      return;
    }
    // Re-arm jednog 'igra' entryja — bez gomilanja i bez auto-Da.
    pushState('', { [KLJUC_ZASTITE]: 'igra' });
    zastitaPovijesti = 'igra';
    if (odluka === 'zadrzi_dijalog') return;
    pendingOdrediste = null; // Back → naslovnica
    napustiDijalog = true;
    neZnamDijalog = false;
  }

  $effect(() => {
    if (typeof window === 'undefined') return;
    const id = partijaId;
    if (zastitaRutaId !== id) {
      zastitaRutaId = id;
      zastitaPovijesti = 'nema';
      pendingOdrediste = null;
      napustiDijalog = false;
    }
    const rezultatiOveRute =
      !!stanje.kraj && stanje.kraj.partijaId === id && prikaziRezultate;
    if (rezultatiOveRute) {
      osigurajZastituPovijesti('rezultati', { sviZasloni: true });
      return;
    }
    const aktivnaIgra =
      !!stanje.partijaId &&
      stanje.partijaId === id &&
      !stanje.kraj &&
      stanje.statusSpremanja === 'nije_zavrsena' &&
      !jeEliminiran;
    if (!aktivnaIgra || potvrdenMobilni !== true) {
      if (zastitaPovijesti !== 'rezultati') zastitaPovijesti = 'nema';
      return;
    }
    if (zastitaPovijesti === 'nema') osigurajZastituPovijesti('igra');
  });

  // Linkovi s rezultata ove rute: zapamti kraj; očisti store samo ako je to ista partija.
  // #200: /obavijesti privremeno zadrži kraj u storeu (prikaz sandučića).
  // #208: Back s Obavijesti na završenu partiju hvata layout politika → naslovnica.
  // C03: in-app napuštanje AKTIVNE partije samo na potvrđenom mobilnom pathu.
  beforeNavigate(({ type, from, to, cancel }) => {
    if (odlazakNakonZavrsetkaUTijeku || potvrdenaNavigacijaUTijeku) {
      return;
    }
    const rutaId = partijaId;
    if (!rutaId) return;

    if (type === 'popstate') {
      // KT1: razlikuj shallow (ista putanja) od stvarne history navigacije.
      const odluka = odlukaBeforeNavigatePopstate({
        fromPathname: from?.url.pathname,
        toPathname: to?.url.pathname,
        aktivnoSudjelovanje:
          potvrdenMobilni === true && aktivnoSudjelovanjeZaNapustanje,
        aktualnaPartijaId: stanje.partijaId ?? rutaId,
        eliminiran: jeEliminiran,
        terminal: gameplayZavrsen || Boolean(stanje.kraj),
      });
      if (odluka === 'prepusti_window_handleru') return;
      if (odluka === 'potvrdi_napustanje' && to) {
        cancel();
        pendingOdrediste = normalizirajPendingOdrediste({
          pathname: to.url.pathname,
          search: to.url.search,
          hash: to.url.hash,
        });
        napustiDijalog = true;
        neZnamDijalog = false;
        return;
      }
      // dopusti — završena / elim / bez aktivnog sudjelovanja
      if (stanje.kraj?.partijaId === rutaId) {
        oznaciPartijuZavrsenom(rutaId);
      }
      if (!to || to.url.pathname.startsWith('/partija/')) return;
      napustiPrivatnuSobuAkoTreba(to.url.pathname);
      if (!trebaOcistitiStorePriNavigaciji({ odredistePathname: to.url.pathname })) return;
      const akcijaPop = akcijaNakonPregledaZavrsenePartije({
        zavrsenaPartijaId: rutaId,
        stanjePartijaId: stanje.partijaId,
      });
      if (!akcijaPop?.ocistiLokalno) return;
      if (stanje.kraj?.partijaId !== rutaId && !jePartijaPoznatoZavrsena(rutaId)) return;
      napustiLokalnuPartiju();
      zaustaviGovor();
      return;
    }

    if (
      potvrdenMobilni === true &&
      to &&
      trebaPotvrduNapustanjaNavigacije({
        aktivnoSudjelovanje: aktivnoSudjelovanjeZaNapustanje,
        aktualnaPartijaId: stanje.partijaId ?? rutaId,
        odredistePathname: to.url.pathname,
      })
    ) {
      cancel();
      pendingOdrediste = normalizirajPendingOdrediste({
        pathname: to.url.pathname,
        search: to.url.search,
        hash: to.url.hash,
      });
      napustiDijalog = true;
      neZnamDijalog = false;
      return;
    }

    if (stanje.kraj?.partijaId === rutaId) {
      oznaciPartijuZavrsenom(rutaId);
    }
    // Kao na 6e64050: druga /partija/* (Igraj ponovo, izazov…) ne prolazi kroz cleanup storea ovdje.
    if (!to || to.url.pathname.startsWith('/partija/')) return;
    napustiPrivatnuSobuAkoTreba(to.url.pathname);
    if (!trebaOcistitiStorePriNavigaciji({ odredistePathname: to.url.pathname })) return;
    const akcija = akcijaNakonPregledaZavrsenePartije({
      zavrsenaPartijaId: rutaId,
      stanjePartijaId: stanje.partijaId,
    });
    if (!akcija?.ocistiLokalno) return;
    if (stanje.kraj?.partijaId !== rutaId && !jePartijaPoznatoZavrsena(rutaId)) return;
    napustiPrivatnuSobuAkoTreba(to.url.pathname);
    napustiLokalnuPartiju();
    zaustaviGovor();
  });

  onMount(() => {
    window.addEventListener('popstate', naPopstateZastite);
    return () => window.removeEventListener('popstate', naPopstateZastite);
  });

  // Globalni game-state listener je izvor istine i nakon reconnecta. Ako aktivni
  // ekran propusti jedan Socket.IO event, promjena reda ipak mora otključati
  // ili zaključati unos bez čekanja na refresh.
  // C03: mobilni X — stamp; desktop „Ne znam” — legacy zaključavanje; leave ostaje kroz tuđi red.
  $effect(() => {
    if (stanje.partijaId !== partijaId) return;
    kontrolerSlanja.obavijestiPromjenuReda(stanje.partijaId, stanje.turnToken);
    const terminal = gameplayZavrsen || Boolean(stanje.ponistenaPoruka);
    const mobilniXStamp = potvrdenMobilni === true && predajaStamp != null;
    if (
      trebaZatvoritiDijalogPredaje({
        dijalogOtvoren: neZnamDijalog,
        nacin: mobilniXStamp ? 'mobilni_stamp' : 'desktop',
        stampPartijaId: predajaStamp?.partijaId,
        stampTurnToken: predajaStamp?.turnToken,
        aktualnaPartijaId: stanje.partijaId,
        aktualniTurnToken: stanje.turnToken,
        eliminiran: jeEliminiran,
        terminal,
        sustavBiraRijec: stanje.sustavBiraRijec,
        jeNaPotezu,
      })
    ) {
      neZnamDijalog = false;
      predajaStamp = null;
    }
    if (
      trebaZatvoritiDijalogNapustanja({
        dijalogOtvoren: napustiDijalog,
        eliminiran: jeEliminiran,
        terminal,
      })
    ) {
      napustiDijalog = false;
      pendingOdrediste = null;
    }
    // Završen gameplay samo oslobađa slanje; kontekst čuva riječ za zakašnjeli ACK.
    if (gameplayZavrsen || stanje.ponistenaPoruka) {
      kontrolerSlanja.oslobodiBlokaduZadrziKontekst({ partijaId: stanje.partijaId });
    }
  });

  $effect(() => {
    const rijec = stanje.zadnjaRijec;
    const vrsta = stanje.zadnjaRijecVrsta;
    if (stanje.partijaId !== partijaId || !rijec || !vrsta) return;
    if (
      prikazanaRijec?.rijec === rijec &&
      prikazanaRijec.vrsta === vrsta &&
      prikazanaRijec.igracId === stanje.zadnjaRijecIgracId
    ) return;
    prethodnaRijecStola = prikazanaRijec?.rijec ?? null;
    prikazanaRijec = {
      id: -Date.now(),
      redniBroj: 0,
      igracId: stanje.zadnjaRijecIgracId,
      vrsta,
      rijec,
      trazenaSlova: stanje.trazenaSlova,
      vrijeme: new Date().toISOString(),
    };
  });

  $effect(() => {
    const potez = prikazanaRijec;
    if (!potez?.rijec || !$glasUkljucen) return;
    if (prethodnoIzgovorenaRijec?.id === potez.id && prethodnoIzgovorenaRijec.rijec === potez.rijec) return;
    prethodnoIzgovorenaRijec = { id: potez.id, rijec: potez.rijec };
    izgovoriRijec(potez.rijec);
  });

  let sustavBrojac = $state(5);
  let sustavBrojacIntervalId: ReturnType<typeof setInterval> | null = null;
  let prikaziKonfetiRezultata = $state(false);

  /** Stvarni mount osnovnog waiting elementa (ne hardkodirani true). */
  let pocetnoCekanjeEl = $state<HTMLElement | null>(null);
  const overlayPocetkaMontiran = $derived(Boolean(pocetnoCekanjeEl));

  // Client Ready: mount + tick, zatim idempotentni retry dok server ne objavi rok.
  $effect(() => {
    const ciljId = partijaId ?? '';
    if (!jePripremaPocetka) {
      if (stanje.fazaPocetka === 'odbrojavanje' && ciljId) {
        potvrdiOdbrojavanjePocetka(ciljId);
      }
      return;
    }
    if (!ciljId) return;
    const overlayMontiran = overlayPocetkaMontiran;
    let otkazano = false;
    const pokusajEmisa = () => {
      if (otkazano) return;
      const ulaz = {
        rutaPartijaId: ciljId,
        stanjePartijaId: stanje.partijaId,
        kontekst: stanje.kontekst,
        fazaPocetka: stanje.fazaPocetka,
        runda: stanje.runda,
        pocetakPartijeIso: stanje.pocetakPartijeIso,
        istekIzboraIso: stanje.istekIzboraIso,
        overlayMontiran,
      };
      if (!smijePoslatiPartijaSpreman(ulaz)) return;
      oznaciSpremanPoslan(ciljId);
      if (dijagnostikaAktivna()) {
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'client_ready',
          partijaId: ciljId,
          faza: 'pocetak',
          detalj: stanje.kontekst ?? undefined,
        });
      }
      dohvatiSocket().emit('partija:spreman', { partijaId: ciljId });
    };
    void tick().then(() => {
      pokusajEmisa();
    });
    const intervalId = setInterval(pokusajEmisa, SPREMAN_RETRY_MS);
    return () => {
      otkazano = true;
      clearInterval(intervalId);
    };
  });

  $effect(() => {
    // Međurundi „Nova runda za…” — ne početni overlay (zvuk/UI u PocetnoOdbrojavanje).
    if (stanje.runda === 0 || !stanje.sustavBiraRijec || !stanje.istekIzboraIso) {
      if (sustavBrojacIntervalId !== null) {
        clearInterval(sustavBrojacIntervalId);
        sustavBrojacIntervalId = null;
      }
      return;
    }
    const deadlineIso = stanje.istekIzboraIso;
    const partijaZaTrace = stanje.partijaId ?? 'nepoznata';
    const maxSek = Math.max(1, Math.ceil(TRAJANJE_IZBORA_SUSTAVA_MS / 1000));
    const deadlineMs = Date.parse(deadlineIso);
    if (dijagnostikaAktivna()) {
      zabiljeziKlijentskoOdbrojavanje({
        dogadaj: 'countdown_mount',
        partijaId: stanje.partijaId ?? undefined,
        faza: 'medurunda',
        deadlineIso,
      });
    }
    if (Number.isFinite(deadlineMs)) {
      zakaziZvukoveOdbrojavanja({
        partijaId: partijaZaTrace,
        faza: 'medurunda',
        deadlineKljuc: deadlineIso,
        deadlineMs,
        maxSek,
        koristiPomakSata: true,
      });
    }
    const sidro = novoSidroOdbrojavanja();
    let prikazaniBroj: number | null = null;
    let zadnjiBroj: number | null = null;
    const azurirajBrojac = () => {
      const tick = izracunajPrijelazniTick({
        deadlineIso,
        maxSek,
        prikazana: prikazaniBroj,
        sidro,
        sadaMonotonicMs: performance.now(),
      });
      const preostalo = tick.prikazana ?? 0;
      prikazaniBroj = tick.prikazana;
      sustavBrojac = preostalo;
      if (dijagnostikaAktivna() && preostalo !== zadnjiBroj) {
        zadnjiBroj = preostalo;
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'tick',
          partijaId: stanje.partijaId ?? undefined,
          faza: 'medurunda',
          deadlineIso,
          broj: preostalo,
          preostaloMsDateNow: Date.parse(deadlineIso) - Date.now(),
          preostaloMsPomakSata: tick.preostaloMs,
          pomakSataMs: dohvatiPomakSataMs(),
          detalj: 'broj_promjena',
        });
      }
      if (tick.prikazana != null) {
        const kljuc = kljucOdbrojavanjeTicka({
          partijaId: partijaZaTrace,
          faza: 'medurunda',
          deadlineIso,
          sekunda: tick.prikazana,
        });
        if (smijePustitiOdbrojavanjeTick(kljuc)) {
          postaviKontekstAudioOdbrojavanja({
            partijaId: stanje.partijaId ?? undefined,
            faza: 'medurunda',
            deadlineIso,
            broj: tick.prikazana,
          });
          try {
            pustiAudio('odbrojavanje-single-count-sound', {
              partijaId: stanje.partijaId ?? undefined,
              faza: 'medurunda',
              deadlineIso,
              broj: tick.prikazana,
            });
          } finally {
            postaviKontekstAudioOdbrojavanja(null);
          }
        }
      }
    };
    azurirajBrojac();
    sustavBrojacIntervalId = setInterval(azurirajBrojac, 250);
    return () => {
      if (sustavBrojacIntervalId !== null) clearInterval(sustavBrojacIntervalId);
      sustavBrojacIntervalId = null;
      otkaziZvukoveOdbrojavanja({
        partijaId: partijaZaTrace,
        faza: 'medurunda',
        deadlineKljuc: deadlineIso,
      });
    };
  });

  $effect(() => {
    // Countdown iz zavrsniPrijelaz / zaključani rok. Kraj:
    // - reactive samo kad countdown još nije zaključan (E2E inject / sam kraj);
    // - inače untrack — interval već polla otkrijRezultate; reactive kraj bi
    //   cancel+rebuild sidra/3-2-1 i hitchao audio.
    const prijelaz = stanje.zavrsniPrijelaz;
    const zakljucani = stanje.zakljucaniPrikazRezultataOdIso;
    const countdownZakljucan = Boolean(prijelaz || zakljucani);
    const krajZaUlaz = countdownZakljucan
      ? untrack(() => stanje.kraj)
      : stanje.kraj;
    const krajPartijaId = krajZaUlaz?.partijaId ?? null;
    const partijaIdZaRez = prijelaz?.partijaId ?? krajPartijaId ?? null;
    if (!partijaIdZaRez && !zakljucani) return;
    const aktivnaPartijaId = partijaIdZaRez ?? stanje.partijaId;
    if (!aktivnaPartijaId) return;

    if (stanje.rezultatiPrikazaniPartijaId === aktivnaPartijaId) {
      prikaziRezultate = true;
      sekundeDoRezultata = 0;
      untrack(() => {
        const kraj = stanje.kraj;
        if (kraj?.partijaId !== aktivnaPartijaId) return;
        const pobjednikId = kraj.plasmani.find((igrac) => igrac.plasman === 1)?.igracId;
        const uspjehIzazova = jeIzazov && stanje.izazovTerminal?.status === 'uspjeh';
        const pobjedaOstalo = !jeIzazov && pobjednikId === stanje.mojIgracId;
        if ((uspjehIzazova || pobjedaOstalo) && trebaKonfetiRezultata(kraj.partijaId)) {
          prikaziKonfetiRezultata = true;
        }
      });
      return;
    }

    prikaziRezultate = false;
    const odgodaRezultataMs = odgodaPrikazaRezultataMs(
      stanje.kontekst ?? (jeTrening ? 'trening' : jeIzazov ? 'izazov' : 'javna'),
    );
    const serverskiDeadlineIso = odaberiDeadlineRezultata({
      zakljucaniDeadlineIso: zakljucani,
      prikazRezultataOdIso: prijelaz?.prikazRezultataOdIso ?? null,
      // Krajov rok samo kao fallback ulaza; ne subscribe na kraj tijekom zaključanog countdowna.
      resultsVisibleAtIso: untrack(() => stanje.kraj?.prikazRezultataOdIso ?? null),
    });
    const maxSekRezultata = Math.max(1, Math.ceil(odgodaRezultataMs / 1000));

    let pljesakOdsviren = false;
    const pokusajPljesak = () => {
      if (pljesakOdsviren) return;
      const kraj = stanje.kraj;
      if (!kraj || kraj.partijaId !== aktivnaPartijaId) return;
      // #159: pljesak pobjede lokalnom ljudskom pobjedniku; ne duplirati nakon Kaladonta.
      // U Izazovima samo uz uspješan izazov — pobjeda partije bez ispunjenih uvjeta ne svira pljesak.
      if (jeIzazov && !stanje.izazovTerminal) return;
      const pobjednikId = kraj.plasmani.find((igrac) => igrac.plasman === 1)?.igracId;
      const pljesakIzazovaOk = !jeIzazov || stanje.izazovTerminal?.status === 'uspjeh';
      if (pljesakIzazovaOk) {
        pokusajPljesakPobjede(kraj.partijaId, stanje.mojIgracId, pobjednikId);
      }
      pljesakOdsviren = true;
    };

    const otkrijRezultate = () => {
      const kraj = stanje.kraj;
      // Server šalje partija:kraj tek nakon upisa — prisutnost kraja ≡ spremljeno
      // (E2E inject / race gdje statusSpremanja još nije osvježen).
      const statusZaOtkrivanje =
        kraj && kraj.partijaId === aktivnaPartijaId
          ? 'rezultati_spremljeni'
          : stanje.statusSpremanja;
      if (
        !smijeOtkritiKonacneRezultate({
          rokIstekao: true,
          imaKraj: Boolean(kraj && kraj.partijaId === aktivnaPartijaId),
          statusSpremanja: statusZaOtkrivanje,
        })
      ) {
        return false;
      }
      if (!kraj) return false;
      stanje.rezultatiPrikazaniPartijaId = kraj.partijaId;
      prikaziRezultate = true;
      sekundeDoRezultata = 0;
      pustiAudio('partija-kraj');
      const pobjednikId = kraj.plasmani.find((igrac) => igrac.plasman === 1)?.igracId;
      const uspjehIzazova = jeIzazov && stanje.izazovTerminal?.status === 'uspjeh';
      const pobjedaOstalo = !jeIzazov && pobjednikId === stanje.mojIgracId;
      if ((uspjehIzazova || pobjedaOstalo) && trebaKonfetiRezultata(kraj.partijaId)) {
        prikaziKonfetiRezultata = true;
      }
      return true;
    };

    // Serverski ISO → zajednički sat. Lokalni rezervni rok nije serverski deadline.
    if (serverskiDeadlineIso) {
      const sidro = novoSidroOdbrojavanja();
      const trenutni = izracunajPrijelazniTick({
        deadlineIso: serverskiDeadlineIso,
        maxSek: maxSekRezultata,
        prikazana: null,
        sidro,
        sadaMonotonicMs: performance.now(),
      });
      if (trenutni.prikazana == null) {
        sekundeDoRezultata = 0;
        // Ne čitaj kraj/status u sync putu (untrack) — inače dolazak kraja restarta effect/zvukove.
        if (untrack(() => otkrijRezultate())) return;
        // Rok istekao, DB još nije gotov — zadrži sažetak na 0; interval čeka kraj.
      }
      if (dijagnostikaAktivna()) {
        zabiljeziKlijentskoOdbrojavanje({
          dogadaj: 'countdown_mount',
          partijaId: aktivnaPartijaId,
          faza: 'rezultati',
          deadlineIso: serverskiDeadlineIso,
        });
      }
      const deadlineMs = Date.parse(serverskiDeadlineIso);
      if (Number.isFinite(deadlineMs) && trenutni.prikazana != null) {
        zakaziZvukoveOdbrojavanja({
          partijaId: aktivnaPartijaId,
          faza: 'rezultati',
          deadlineKljuc: serverskiDeadlineIso,
          deadlineMs,
          maxSek: maxSekRezultata,
          koristiPomakSata: true,
        });
      }
      let prikazaniBroj: number | null = trenutni.prikazana;
      let zadnjiBrojRez: number | null = null;
      const azuriraj = () => {
        pokusajPljesak();
        const tick = izracunajPrijelazniTick({
          deadlineIso: serverskiDeadlineIso,
          maxSek: maxSekRezultata,
          prikazana: prikazaniBroj,
          sidro,
          sadaMonotonicMs: performance.now(),
        });
        const preostalo = tick.prikazana ?? 0;
        prikazaniBroj = tick.prikazana;
        sekundeDoRezultata = preostalo;
        if (dijagnostikaAktivna() && preostalo !== zadnjiBrojRez) {
          zadnjiBrojRez = preostalo;
          zabiljeziKlijentskoOdbrojavanje({
            dogadaj: 'tick',
            partijaId: aktivnaPartijaId,
            faza: 'rezultati',
            deadlineIso: serverskiDeadlineIso,
            broj: preostalo,
            preostaloMsDateNow: Date.parse(serverskiDeadlineIso) - Date.now(),
            preostaloMsPomakSata: tick.preostaloMs,
            pomakSataMs: dohvatiPomakSataMs(),
            detalj: 'broj_promjena',
          });
        }
        if (tick.prikazana != null) {
          const kljuc = kljucOdbrojavanjeTicka({
            partijaId: aktivnaPartijaId,
            faza: 'rezultati',
            deadlineIso: serverskiDeadlineIso,
            sekunda: tick.prikazana,
          });
          if (smijePustitiOdbrojavanjeTick(kljuc)) {
            postaviKontekstAudioOdbrojavanja({
              partijaId: aktivnaPartijaId,
              faza: 'rezultati',
              deadlineIso: serverskiDeadlineIso,
              broj: tick.prikazana,
            });
            try {
              pustiAudio('odbrojavanje-single-count-sound', {
                partijaId: aktivnaPartijaId,
                faza: 'rezultati',
                deadlineIso: serverskiDeadlineIso,
                broj: tick.prikazana,
              });
            } finally {
              postaviKontekstAudioOdbrojavanja(null);
            }
          }
        }
        if (tick.prikazana == null) {
          sekundeDoRezultata = 0;
          otkrijRezultate();
        }
      };
      azuriraj();
      const intervalId = setInterval(azuriraj, 250);
      return () => {
        clearInterval(intervalId);
        otkaziZvukoveOdbrojavanja({
          partijaId: aktivnaPartijaId,
          faza: 'rezultati',
          deadlineKljuc: serverskiDeadlineIso,
        });
      };
    }

    rezervniRokRezultataMs ??= Date.now() + odgodaRezultataMs;
    const lokalniKljuc = `lokalni:${rezervniRokRezultataMs}`;
    const trenutniLokalni = izracunajLokalniPrijelazniTick({
      rokWallMs: rezervniRokRezultataMs,
      maxSek: maxSekRezultata,
      prikazana: null,
      sadaWallMs: Date.now(),
    });
    if (trenutniLokalni.prikazana == null) {
      sekundeDoRezultata = 0;
      if (untrack(() => otkrijRezultate())) return;
    }
    zakaziZvukoveOdbrojavanja({
      partijaId: aktivnaPartijaId,
      faza: 'rezultati',
      deadlineKljuc: lokalniKljuc,
      deadlineMs: rezervniRokRezultataMs,
      maxSek: maxSekRezultata,
      koristiPomakSata: false,
    });
    let prikazaniBroj: number | null = null;
    const azurirajLokalni = () => {
      pokusajPljesak();
      const tick = izracunajLokalniPrijelazniTick({
        rokWallMs: rezervniRokRezultataMs!,
        maxSek: maxSekRezultata,
        prikazana: prikazaniBroj,
        sadaWallMs: Date.now(),
      });
      prikazaniBroj = tick.prikazana;
      sekundeDoRezultata = tick.prikazana ?? 0;
      if (tick.prikazana != null) {
        const kljuc = kljucOdbrojavanjeTicka({
          partijaId: aktivnaPartijaId,
          faza: 'rezultati',
          deadlineIso: lokalniKljuc,
          sekunda: tick.prikazana,
        });
        if (smijePustitiOdbrojavanjeTick(kljuc)) {
          pustiAudio('odbrojavanje-single-count-sound', {
            partijaId: aktivnaPartijaId,
            faza: 'rezultati',
            deadlineIso: lokalniKljuc,
            broj: tick.prikazana,
          });
        }
      }
      if (tick.prikazana == null) {
        sekundeDoRezultata = 0;
        otkrijRezultate();
      }
    };
    azurirajLokalni();
    const intervalId = setInterval(azurirajLokalni, 250);
    return () => {
      clearInterval(intervalId);
      otkaziZvukoveOdbrojavanja({
        partijaId: aktivnaPartijaId,
        faza: 'rezultati',
        deadlineKljuc: lokalniKljuc,
      });
    };
  });

  $effect(() => {
    const aktivan = Boolean(stanje.kraj && prikaziRezultate);
    if (!aktivan) {
      if (brojSanducicSazetka !== 0) brojSanducicSazetka = 0;
      if (zavrsniSazetakPotvrden) zavrsniSazetakPotvrden = false;
      return;
    }
    // Reaktivno na osvježen sažetak (npr. poruke stigle tijekom igre).
    void stanjeSanducica.zaNajavu;
    if (zavrsniSazetakPotvrden) return;
    const broj = dohvatiBrojZaZavrsniSazetak();
    if (broj <= 0) return;
    brojSanducicSazetka = broj;
    zavrsniSazetakPotvrden = true;
    void potvrdiZavrsniSazetak();
  });

  async function ucitajPoteze(prikaziZadnjuRijec = true, ucitajJos = false) {
    if (ucitavanjePovijesti || !partijaId) return;
    ucitavanjePovijesti = true;
    greskaPovijesti = null;
    try {
      const parametarCursora = ucitajJos && cursorPoteza ? `&cursor=${encodeURIComponent(cursorPoteza)}` : '';
      const odgovor = await api<{ potezi: Potez[]; imaJos: boolean; sljedeciCursor: string | null }>(
        `/partije/${partijaId}/potezi?limit=100${parametarCursora}`,
      );
      potezi = ucitajJos ? [...potezi, ...odgovor.potezi] : odgovor.potezi;
      imaJosPoteza = odgovor.imaJos;
      cursorPoteza = odgovor.sljedeciCursor;
      if (prikaziZadnjuRijec) {
        if (stanje.partijaId === partijaId && stanje.zadnjaRijec && stanje.zadnjaRijecVrsta) return;
        const sRijeci = odgovor.potezi.filter((potez) => potez.rijec);
        prikazanaRijec = sRijeci.at(-1) ?? null;
        prethodnaRijecStola =
          prikazanaRijec && prikazanaRijec.vrsta !== 'sustav_rijec' ? (sRijeci.at(-2)?.rijec ?? null) : null;
      }
    } catch {
      greskaPovijesti = 'Riječi se trenutno ne mogu učitati.';
    } finally {
      ucitavanjePovijesti = false;
    }
  }

  async function ucitajPotezeZaPrijavu(ucitajJos = false) {
    if (!partijaId) return;
    if (ucitavanjePotezaPrijava) {
      await obecanjePotezaPrijava;
      return;
    }
    // Trening sada ima retke poteza. Prazan odgovor i dalje ostavlja lokalni popis.
    if (ucitajJos && !cursorPotezaPrijava) return;
    ucitavanjePotezaPrijava = true;
    greskaPotezaPrijava = null;
    obecanjePotezaPrijava = (async () => {
      try {
        const parametarCursora = ucitajJos && cursorPotezaPrijava
          ? `&cursor=${encodeURIComponent(cursorPotezaPrijava)}`
          : '';
        const odgovor = await api<{ potezi: Potez[]; imaJos: boolean; sljedeciCursor: string | null }>(
          `/partije/${partijaId}/potezi?limit=100&smjer=desc${parametarCursora}`,
        );
        spojiPotezeZaPrijavuNajnovijePrvo(odgovor.potezi, ucitajJos);
        imaJosPotezaPrijava = odgovor.imaJos;
        cursorPotezaPrijava = odgovor.sljedeciCursor;
      } catch {
        greskaPotezaPrijava = 'Riječi se trenutno ne mogu učitati.';
        ucitajPrihvaceneZaPrijavuIzSpremnika(partijaId);
      } finally {
        ucitavanjePotezaPrijava = false;
        obecanjePotezaPrijava = null;
      }
    })();
    await obecanjePotezaPrijava;
  }

  const REAKCIJE_EMOJI: Record<BrzaPoruka, string> = {
    pozdrav: '👋',
    sorry: '😅',
    'dobro-odigrano': '👏',
    najjaci: '😎',
    cao: '👋',
    hej: '👋',
    oprosi: '😅',
    'svaka-cast': '👏',
  };
  const REAKCIJE_EMOJI_PROSIRENE: Record<VrstaReakcije, string> = { ...REAKCIJE_EMOJI, tuzan: '😢' };

  const REAKCIJE_TEKST: Record<BrzaPoruka, string> = {
    pozdrav: 'Bok!',
    sorry: 'Nemoj zamjerit',
    'dobro-odigrano': 'Bravo!',
    najjaci: 'Hvala',
    cao: 'Ćao!',
    hej: 'Hej!',
    oprosi: 'Oprosti!',
    'svaka-cast': 'Svaka čast!',
  };
  const REAKCIJE_TEKST_PROSIRENE: Record<VrstaReakcije, string> = { ...REAKCIJE_TEKST, tuzan: 'Ne znam' };

  onMount(() => {
    const naPageHide = (event: PageTransitionEvent) => posaljiOdustajanjeTutoriala(event);
    window.addEventListener('pagehide', naPageHide);
    // Kuka mora pokazivati na proxy koji ova stranica crta, ne na drugi Vite chunk.
    const e2eProzor = window as Window & {
      __KALADONT_E2E_STANJE__?: typeof stanje;
      __KALADONT_E2E_EMIT__?: (event: string, data: unknown) => void;
    };
    const sinhronizirajPrikazanuRijec = (data: unknown) => {
      if (!data || typeof data !== 'object') return;
      const snimka = data as {
        partijaId?: string;
        zadnjaRijec?: string | null;
        zadnjaRijecVrsta?: string | null;
        zadnjaRijecIgracId?: string | null;
        trazenaSlova?: string | null;
      };
      if (!snimka.zadnjaRijec || (snimka.partijaId && snimka.partijaId !== partijaId)) return;
      prikazanaRijec = {
        id: -Date.now(),
        redniBroj: 0,
        igracId: snimka.zadnjaRijecIgracId ?? null,
        vrsta: snimka.zadnjaRijecVrsta === 'sustav_rijec' ? 'sustav_rijec' : 'rijec',
        rijec: snimka.zadnjaRijec,
        trazenaSlova: snimka.trazenaSlova ?? null,
        vrijeme: new Date().toISOString(),
      };
    };
    const naE2EDogadaj = (ev: Event) => {
      const detalj = (ev as CustomEvent<{ event?: string; data?: unknown }>).detail;
      if (detalj?.event === 'partija:stanje') sinhronizirajPrikazanuRijec(detalj.data);
    };
    const emitirajE2E = (event: string, data: unknown) => {
      primijeniE2EDogadaj(event, data);
    };
    e2eProzor.__KALADONT_E2E_STANJE__ = stanje;
    e2eProzor.__KALADONT_E2E_EMIT__ = emitirajE2E;
    window.addEventListener('kaladont:e2e-dogadaj', naE2EDogadaj);
    ucitajOdbijeneIzSpremnika(partijaId);
    ucitajPrijavljeneOdbijene(partijaId);
    ucitajPrihvaceneZaPrijavuIzSpremnika(partijaId);
    void ucitajPoteze(false);
    const socket = dohvatiSocket();

    const prikaziReakciju = (igracId: string, poruka: VrstaReakcije, saZvukom = true) => {
      // C07: sinkroni guard za globalni handler — bez oblaka / chat SFX.
      if (jePotiskivanjeProlaznihEfekata()) return;
      const id = sljedeciIdReakcije++;
      reakcije = [...reakcije, { id, igracId, poruka }];
      odskociAvatara = { ...odskociAvatara, [igracId]: (odskociAvatara[igracId] ?? 0) + 1 };
      if (saZvukom) pustiAudio('chat-poruka');
      const timeoutId = setTimeout(() => {
        reakcijeBubbleTimeoutIds.delete(timeoutId);
        reakcije = reakcije.filter((reakcija) => reakcija.id !== id);
      }, 3500);
      reakcijeBubbleTimeoutIds.add(timeoutId);
    };

    const naReakciju = ({ igracId, poruka }: { igracId: string; poruka: BrzaPoruka }) => {
      if (!jeAktualnaPartija()) return;
      prikaziReakciju(igracId, poruka);
    };

    /** Usuglašeno sa stanje-igre: starija verzija ne smije dirati prikazanu riječ. */
    const dogadajJeZastario = (verzija?: number) =>
      verzija != null && verzija > 0 && verzija < stanje.verzijaStanja;

    const naEliminaciju = (eliminacija: Eliminacija) => {
      if (!jeAktualnaPartija()) return;
      if (dogadajJeZastario(eliminacija.verzijaStanja)) return;
      neZnamDijalog = false;
      // #222 C04: eliminacija ne potvrđuje konkretni request — samo domena + token sync.
      if (partijaId) kontrolerSlanja.obavijestiPromjenuReda(partijaId, stanje.turnToken);
      // Ubojita riječ (mrtva slova/kaladont) nikad ne stiže kroz potez:prihvacen - prikaži je iz eliminacije
      if (eliminacija.rijecUzrok && eliminacija.rijecUzrok !== prikazanaRijec?.rijec) {
        prethodnaRijecStola = prikazanaRijec?.rijec ?? null;
        prikazanaRijec = {
          id: -Date.now(),
          redniBroj: 0,
          igracId: eliminacija.bodZa,
          vrsta: 'rijec',
          rijec: eliminacija.rijecUzrok,
          trazenaSlova: null,
          vrijeme: new Date().toISOString(),
        };
      }
      // Lokalna eliminacija — sakrij popup; tuđa eliminacija ne dira lokalnu grešku.
      if (eliminacija.igracId === stanje.mojIgracId) {
        sakrijMobilnuGresku();
      }
      if (eliminacija.razlog !== 'ne_znam') return;
      // C07: tuzan oblak potisnut tijekom mobilnog gameplaya.
      if (jePotiskivanjeProlaznihEfekata()) return;
      const id = sljedeciIdReakcije++;
      reakcije = [...reakcije, { id, igracId: eliminacija.igracId, poruka: 'tuzan' }];
      odskociAvatara = { ...odskociAvatara, [eliminacija.igracId]: (odskociAvatara[eliminacija.igracId] ?? 0) + 1 };
      const timeoutId = setTimeout(() => {
        reakcijeBubbleTimeoutIds.delete(timeoutId);
        reakcije = reakcije.filter((reakcija) => reakcija.id !== id);
      }, 3500);
      reakcijeBubbleTimeoutIds.add(timeoutId);
    };

    // Jedini izvor istine za trenutnu riječ su socket događaji - REST lista služi samo za povijest
    // (fire-and-forget upis u bazu znači da refetch odmah nakon eventa može vratiti stariju listu).
    const naPrihvacenPotez = (potez: PrihvacenPotez) => {
      if (!jeAktualnaPartija()) return;
      if (potez.partijaId && partijaId && potez.partijaId !== partijaId) return;
      if (dogadajJeZastario(potez.verzijaStanja)) return;
      if (jeTutorial && tutorialPomocCekaIshod && potez.igracId === stanje.mojIgracId) {
        oznaciPomocnuRijecOdigranom();
      }
      // #142 C / #222 C04 FIX: domena stola; draft clear isključivo korelirani ACK.
      neZnamDijalog = false;
      // #189: toast iz payloada poteza (ne iz globalnog stanja / rijec:otkljucana).
      prijaviToastIzPrihvacenogPoteza(potez);
      // Red / prefiks / streak / nagrada: samo globalni listener (stanje-igre).
      prethodnaRijecStola = prikazanaRijec?.rijec ?? null;
      const lokalni: Potez = {
        id: -Date.now(),
        redniBroj: 0,
        igracId: potez.igracId,
        vrsta: 'rijec',
        rijec: potez.rijec,
        trazenaSlova: potez.trazenaSlova,
        vrijeme: new Date().toISOString(),
      };
      prikazanaRijec = lokalni;
      if (potez.rijec) {
        dodajPrihvacenuZaPrijavu({
          igracId: potez.igracId,
          rijec: potez.rijec,
          trazenaSlova: potez.trazenaSlova ?? null,
        });
      }
      if (potez.igracId === stanje.mojIgracId) {
        zapamtiMojuRijecZaDijeljenje(potez.rijec);
        lokalniPrihvatioRijecUPartiji = true;
        ugasiFirstTimeHint(stanje.partijaId);
      }
    };

    const naSustavBira = () => {
      if (!jeAktualnaPartija()) return;
      neZnamDijalog = false;
      // Sustav bira nije potvrda naredbe — sync/token rješavaju zahtjev.
      if (partijaId) kontrolerSlanja.obavijestiPromjenuReda(partijaId, stanje.turnToken);
    };

    const naRunduOtvorenu = (runda: RundaOtvorena) => {
      if (!jeAktualnaPartija()) return;
      if (runda.partijaId && partijaId && runda.partijaId !== partijaId) return;
      if (dogadajJeZastario(runda.verzijaStanja)) return;
      if (partijaId) kontrolerSlanja.obavijestiPromjenuReda(partijaId, runda.turnToken);
      prethodnaRijecStola = null;
      prikazanaRijec = {
        id: -Date.now(),
        redniBroj: 0,
        igracId: null,
        vrsta: 'sustav_rijec',
        rijec: runda.rijec,
        trazenaSlova: runda.trazenaSlova,
        vrijeme: new Date().toISOString(),
      };
    };

    const naKraj = (kraj: KrajPartije) => {
      if (kraj.partijaId !== partijaId) return;
      neZnamDijalog = false;
      sakrijMobilnuGresku();
      ocistiCekajuciRequestSync({ partijaId: kraj.partijaId });
      if (partijaId) {
        kontrolerSlanja.oslobodiBlokaduZadrziKontekst({ partijaId });
      }
    };
    const naStanjePartije = (novoStanje: StanjePartije) => {
      if (novoStanje.partijaId !== partijaId) return;
      // Snimka sama po sebi nije potvrda naredbe (A02).
      kontrolerSlanja.snimkaIstogReda(novoStanje.partijaId, novoStanje.turnToken);
      kontrolerSlanja.razrijesiNepoznatPremaSnimci(novoStanje.partijaId, novoStanje.turnToken);
      kontrolerSlanja.obavijestiPromjenuReda(novoStanje.partijaId, novoStanje.turnToken);
    };
    const naOdbijenPotez = (_odbijen: OdbijenPotez) => {
      // Moderne naredbe: legacy bez requestId ne finisha, ne sticky, ne evidencira.
      // Globalni store i dalje svira zvuk / streak. ACK je autoritet za lokalni UX.
      // nema_zahtjeva ≠ svjež legacy — ne koristi zastarjelu riječ.
    };
    const naGresku = (_ulaz: { poruka: string }) => {
      // Tehničke greške modernih naredbi dolaze koreliranim ACK-om (desktopTehnickaPoruka).
    };

    socket.on('reakcija:nova', naReakciju);
    socket.on('partija:eliminacija', naEliminaciju);
    socket.on('potez:prihvacen', naPrihvacenPotez);
    socket.on('potez:odbijen', naOdbijenPotez);
    socket.on('partija:stanje', naStanjePartije);
    socket.on('partija:sustav-bira-rijec', naSustavBira);
    socket.on('partija:runda-otvorena', naRunduOtvorenu);
    socket.on('partija:kraj', naKraj);
    socket.on('greska', naGresku);
    postaviStolReakcijeAktivne(true);
    if (partijaId) {
      const pending = preuzmiPendingReakcije(partijaId);
      // C07: na mobilnom viewportu / potiskivanju — discard (ne prikaz); desktop drain.
      const mobilniViewport =
        typeof window !== 'undefined' && window.matchMedia('(max-width: 999px)').matches;
      if (
        trebaPrikazatiPendingReakcije({
          mobilniViewport,
          potiskivanje: jePotiskivanjeProlaznihEfekata(),
        })
      ) {
        for (const stavka of pending) {
          prikaziReakciju(stavka.igracId, stavka.poruka);
        }
      }
    }

    return () => {
      window.removeEventListener('pagehide', naPageHide);
      window.removeEventListener('kaladont:e2e-dogadaj', naE2EDogadaj);
      if (e2eProzor.__KALADONT_E2E_EMIT__ === emitirajE2E) {
        e2eProzor.__KALADONT_E2E_EMIT__ = primijeniE2EDogadaj;
      }
      postaviStolReakcijeAktivne(false);
      sakrijMobilnuGresku();
      ocistiCekajuciRequestSync(partijaId ? { partijaId } : undefined);
      kontrolerSlanja.ocisti();
      ocistiTimeoutoveReakcija();
      socket.off('reakcija:nova', naReakciju);
      socket.off('partija:eliminacija', naEliminaciju);
      socket.off('potez:prihvacen', naPrihvacenPotez);
      socket.off('potez:odbijen', naOdbijenPotez);
      socket.off('partija:stanje', naStanjePartije);
      socket.off('partija:sustav-bira-rijec', naSustavBira);
      socket.off('partija:runda-otvorena', naRunduOtvorenu);
      socket.off('partija:kraj', naKraj);
      socket.off('greska', naGresku);
    };
  });

  onDestroy(() => {
    napustanjeMobilnogFokusa = true;
    // C07: napusti kontekst samo kao vlasnik tokena (bez nezaštićenog postavi).
    if (tokenPotiskivanjaGen != null) {
      napustiKontekstProlaznihEfekata({
        gen: tokenPotiskivanjaGen,
        partijaId: tokenPotiskivanjaPartijaId,
      });
    } else {
      napustiNepotvrdjeniKontekstProlaznihEfekata();
    }
    ocistiTimeoutoveReakcija();
    if (odbijanjeGumbaTimeout) clearTimeout(odbijanjeGumbaTimeout);
    sakrijMobilnuGresku();
    ocistiCekajuciRequestSync();
    ocistiTimerToastaNagrade();
    kontrolerSlanja.ocisti();
    zaustaviGovor();
    posaljiOdustajanjeTutoriala();
  });

  $effect(() => {
    if (!jeTutorial || !tutorialPomocCekaIshod) return;
    stanje.eliminacije.length;
    stanje.brojIskoristenih;
    posaljiIshodPomociTutorialaAkoTreba(tutorialKorak === 'zavrsetak');
  });
</script>

<svelte:head>
  <title>Igra | Kaladont</title>
</svelte:head>

<svelte:window onclick={zatvoriIzbornikKlikomIzvan} />

<div class="sr-samo" aria-live="polite" aria-atomic="true">{porukaNaPotezu}</div>

{#snippet osobniRazlogBlok()}
  {#if osobniRazlogMrtvihSlova}
    <p class="osobni-razlog-mrtvih-slova" role="status" data-testid="osobni-razlog-mrtvih-slova">{osobniRazlogMrtvihSlova}</p>
  {/if}
{/snippet}

{#snippet softFeedbackMrtvihSlovaBlok()}
  {#if prikaziSoftFeedbackMrtvihSlova}
    <SoftFeedbackMrtvihSlova
      rijecUzrok={uzrocnaRijecSoftFeedbacka}
      onPrijavi={() => void otvoriPrijavuIzSoftFeedbacka()}
    />
    {#if softFeedbackPanelMontiran && partijaId}
      {#if PanelPrijavaRijeciKomponenta}
        <div class="prijava-rijeci-igra" data-testid="soft-feedback-panel-prijave">
          <PanelPrijavaRijeciKomponenta
            {partijaId}
            potezi={lokalniPoteziZaPrijavu}
            {odbijeneRijeci}
            bind:prijavljeneOdbijene={prijavljeneOdbijeneRijeci}
            {prijavaOdbijeneUTijeku}
            bind:brojDodavanje={brojPrijavaDodavanje}
            bind:limitDodavanjeDosegnut
            onPrijaviOdbijenu={(rijec: string) => prijaviOdbijenuRijec(rijec, true)}
            sakrijZahvaluToast={!gameplayZavrsen}
            ucitavanje={ucitavanjePotezaPrijava}
            greska={greskaPotezaPrijava}
            imaJos={imaJosPotezaPrijava}
            naUcitajJos={() => void ucitajPotezeZaPrijavu(true)}
            naOtvori={() => void ucitajPotezeZaPrijavu(false)}
            bind:otvoreno={softFeedbackPanelOtvoren}
            otvorenoPocetno={true}
          />
        </div>
      {:else if zavrsniChunkGreske.panelRijeci}
        <p class="soft-feedback-ucitavanje" role="alert">Panel prijave riječi nije učitan.</p>
        <button type="button" class="soft-feedback-ponovi" onclick={() => void otvoriPrijavuIzSoftFeedbacka()}>
          Pokušaj ponovo
        </button>
      {:else}
        <p class="soft-feedback-ucitavanje" aria-live="polite">Učitavanje prijave riječi…</p>
      {/if}
    {/if}
  {/if}
{/snippet}

{#snippet objasnjenjeIspada(eliminacija: Eliminacija)}
  {#if potvrdenMobilni === true}
    {@const recena = recenaRijecIspada(eliminacija)}
    {#if recena}
      {@const zavrsetak = zadnjaDva(recena.rijec)}
      <p class="sustav-bira-tko">
        {#if recena.sustav}Igra je dodijelila{:else}{recena.ime} je rekao{/if}
        <strong class="sustav-bira-rijec">{recena.rijec.slice(0, recena.rijec.length - zavrsetak.length)}<span class="sustav-bira-rijec-kraj">{zavrsetak}</span></strong>.
      </p>
    {/if}
  {/if}
  <p class="sustav-bira-obrazlozenje">{sazetakEliminacije(eliminacija)}</p>
{/snippet}

{#snippet zavrsniSazetakBlok()}
  <div class="zavrsni-sazetak" data-testid="zavrsni-sazetak">
    {#if potvrdenMobilni === true && stanje.zadnjaEliminacija}
      {@render objasnjenjeIspada(stanje.zadnjaEliminacija)}
    {/if}
    {#if potvrdenMobilni === true && (jeJavna || jeTrening)}
      {#if !stanje.zadnjaEliminacija}
        <p class="sustav-bira-obrazlozenje">Igra je završena.</p>
      {/if}
    {:else if jeIzazov}
      {@const uvjetBezPogreske = tekstUvjetaBezPogreske(stanje.izazovTerminal?.reason)}
      <p class="pobjednik-sazetak" data-testid="izazov-kraj-sazetak">Izazov je završen.</p>
      {#if uvjetBezPogreske}
        <p class="izazov-uvjet-pogreske" data-testid="izazov-uvjet-bez-pogreske">{uvjetBezPogreske}</p>
      {/if}
    {:else if jeTrening && jeEliminiran}
      <p class="pobjednik-sazetak">Igra je gotova.</p>
    {:else if pobjednikPartije()}
      <p class="pobjednik-sazetak"><strong>{imeIgraca(pobjednikPartije()!.igracId)}</strong> je pobjednik/pobjednica!</p>
    {:else}
      <p class="pobjednik-sazetak">Igra je završena.</p>
    {/if}
    <p class="odbrojavanje-najava" aria-live="polite">
      Rezultati za: <strong>{sekundeDoRezultata}</strong>
    </p>
  </div>
{/snippet}

{#snippet sustavBiraBlok(bezObrazlozenja = false)}
  <div class="sustav-bira-inline" aria-live="polite">
    {#if !bezObrazlozenja}
      {#if stanje.ishodDokazaPoruka}
        <p class="sustav-bira-obrazlozenje">{stanje.ishodDokazaPoruka}</p>
      {:else if stanje.zadnjaEliminacija}
        {@render objasnjenjeIspada(stanje.zadnjaEliminacija)}
      {/if}
    {/if}
    <p class="sustav-bira-tekst">Nova runda za: <strong>{sustavBrojac}</strong></p>
  </div>
{/snippet}

{#snippet mobilniDockStog(odUnosa = false)}
  <div class="mobilni-dock-stog" class:mobilni-dock-stog--od-unosa={odUnosa}>
    {#if jePocetniPrijelaz && !uvodNaMjestuRijeci}
      <PocetnoOdbrojavanje
        rokIso={jePocetnoOdbrojavanje ? rokPocetnogOdbrojavanja : null}
        partijaId={stanje.partijaId ?? ''}
        tekstNajave={tekstNajaveNaPocetku}
        bind:cekanjeEl={pocetnoCekanjeEl}
      />
    {/if}
    {#if stanje.sustavBiraRijec && !gameplayZavrsen && !jePocetniPrijelaz}
      <div class="sustav-bira-inline" aria-live="polite">
        <p class="sustav-bira-tekst">Nova runda za: <strong>{sustavBrojac}</strong></p>
        {#if stanje.ishodDokazaPoruka}
          <p class="sustav-bira-obrazlozenje">{stanje.ishodDokazaPoruka}</p>
        {:else if stanje.zadnjaEliminacija}
          {@render objasnjenjeIspada(stanje.zadnjaEliminacija)}
        {/if}
      </div>
    {/if}
    {#if fazaDokaza && dokaz && !jaDokazujem && !gameplayZavrsen}
      <p class="mobilni-dock-info__tekst">
        {#if cekamDokaz}
          {imeIgraca(dokaz.autorId)} dokazuje nastavak na svoju riječ.
        {:else}
          {imeIgraca(dokaz.autorId)} dokazuje nastavak na ‘{dokaz.izvornaRijec}’. Traži se ‘{dokaz.trazenaSlova}’.
        {/if}
      </p>
    {/if}
    {#if jeEliminiran && !gameplayZavrsen && !stanje.sustavBiraRijec && !osobniRazlogMrtvihSlova}
      <p class="mobilni-dock-info__tekst" role="status">Ispao si</p>
    {/if}
    {#if osobniRazlogMrtvihSlova && !(prikaziZavrsniSazetak && (jeJavna || jeTrening))}
      {@render osobniRazlogBlok()}
    {/if}
    {@render softFeedbackMrtvihSlovaBlok()}
    {#if prikaziZavrsniSazetak && !jeTutorial}
      {@render zavrsniSazetakBlok()}
    {/if}
  </div>
{/snippet}

{#snippet promatracPoruka()}
  {#if stanje.obracunIskustva && !jeTrening}
    <p class="obracun-promatraca">Ukupno iskustva za ovu igru: <strong>{stanje.obracunIskustva.mojeIskustvo.osvojenoIskustvo} XP</strong>. Ako odmah izađeš, sve će i dalje biti spremljeno.</p>
  {/if}
  <div class="promatranje-akcije">
    <span>Promatraš igru.</span>
    <button type="button" onclick={napustiPartiju}>Izađi</button>
  </div>
  {#if !stanje.obracunIskustva || jeTrening}
    <p>{#if jeTrening}Ovo je trening. Možeš slobodno izaći.{:else}Možeš slobodno izaći. Tvoj rezultat spremit će se kada igra završi.{/if}</p>
  {/if}
{/snippet}

{#snippet trenutnaRijec(rijec: string)}
  {@const zavrsetak = zadnjaDva(rijec)}
  <strong class="trenutna-rijec">{rijec.slice(0, rijec.length - zavrsetak.length)}<span class="trenutna-rijec-zavrsetak">{zavrsetak}</span></strong>
{/snippet}

{#snippet karticaTrazenaSlova()}
  {#if stanje.trazenaSlova}
    <div class="rijec-kartica">
      {#key prikazanaRijec?.rijec ?? stanje.trazenaSlova}
        <div class="rijec-sadrzaj">
          <p class="trazena-slova">Traži se riječ na: <strong>{stanje.trazenaSlova.toUpperCase()}</strong></p>
        </div>
      {/key}
      <div class="sustav-dodijelio-slot" aria-live="polite">
        {#if prikazanaRijec?.rijec && prikazanaRijec.vrsta === 'sustav_rijec'}
          {@const sustavRijec = prikazanaRijec.rijec}
          {@const sustavZavrsetak = zadnjaDva(sustavRijec)}
          <p class="sustav-dodijelio sustav-dodijelio-inline">
            <span class="sustav-dodijelio-tekst">Igra je dodijelila</span>
            <strong class="sustav-dodijelio-rijec" aria-label={sustavRijec}>
              <span class="sustav-dodijelio-tijelo">{sustavRijec.slice(0, sustavRijec.length - sustavZavrsetak.length)}</span><span class="sustav-dodijelio-zavrsetak">{sustavZavrsetak}</span>
            </strong>
          </p>
        {/if}
      </div>
    </div>
  {/if}
{/snippet}

{#snippet karticaTrazenaSlovaDesktop()}
  {#if stanje.trazenaSlova}
    {@const posljednja = prikazanaRijec?.rijec ?? null}
    {@const dijelovi = podijeliTrenutnuRijec(posljednja, stanje.trazenaSlova)}
    <div class="stol-trazena" aria-live="polite">
      {#key `${posljednja ?? ''}|${stanje.trazenaSlova}`}
        <div class="stol-trazena__sadrzaj">
          {#if posljednja}
            <p class="stol-trazena__rijec" aria-label={posljednja}>
              <span class="stol-trazena__tijelo">{dijelovi.tijelo}</span>{#if dijelovi.zavrsetak}<span class="stol-trazena__zavrsetak">{dijelovi.zavrsetak}</span>{/if}
            </p>
          {/if}
        </div>
      {/key}
    </div>
  {/if}
{/snippet}

{#snippet porukaOdbijenogPoteza()}
  <p class="poruka-poteza" role="alert">
    <img class="poruka-poteza__ikona" src="/ikone/ui-upozorenje-narancasti-usklicnik.webp" alt="" width="42" height="42" />
    <span class="poruka-poteza__tekst">
      {#if greskaNePostojiKaoPoruka && odbijenaNepostojecaRijec}
        <strong class="odbijena-rijec">{odbijenaNepostojecaRijec}</strong> ne postoji u našem rječniku
        {#if !jeTutorial}
        <button
          type="button"
          class="prijava-uz-gresku"
          data-testid="prijava-odbijene-rijeci"
          disabled={natpisPrijaveOdbijene(odbijenaNepostojecaRijec) !== TEKST_PRIJAVI_ODBIJENU}
          onpointerdown={(event) => event.preventDefault()}
          onclick={() => void prijaviOdbijenuUzGresku(odbijenaNepostojecaRijec!)}
        >{natpisPrijaveOdbijene(odbijenaNepostojecaRijec)}</button>
        {#if porukaNeuspjelaPrijava}
          <span class="prijava-uz-gresku-poruka" role="alert">{porukaNeuspjelaPrijava}</span>
        {/if}
        {/if}
      {:else if greskaIskoristenaKaoPoruka && iskoristeniOblik}
        {uvodPorukeOblika}<strong class="odbijena-rijec">{iskoristeniOblik}</strong>{krajPorukeOblika}
      {:else if greskaIskoristenaKaoPoruka && iskoristenaRijec}
        <strong class="odbijena-rijec">{iskoristenaRijec}</strong> je već bila.
      {:else if vlastitoImeRijec}
        {PORUKE.vlastitoImeNijeDopusteno()}
      {:else}
        {porukaPoteza}
      {/if}
    </span>
  </p>
{/snippet}

<EfemerniToast />
{#if toastNagradeJeVidljiv(toastNagrade) && toastNagrade.sadrzaj}
  <div
    class="toast-nagrade-poteza"
    class:toast-nagrade-poteza--vrh={toastNagrade.sadrzaj.retci.some((redak) => redak.vrsta === 'eliminacija' || redak.vrsta === 'pobjeda')}
    role="status"
    aria-live="polite"
    data-testid="toast-nagrade-poteza"
    use:povuciZaZatvaranje={{
      onZatvori: () => primijeniToastNagrade(zatvoriToastNagrade()),
    }}
  >
    {#each toastNagrade.sadrzaj.retci as redak (`${redak.vrsta}-${redak.tekst}`)}
      <p
        class:toast-nagrade-kaladont={redak.vrsta === 'kaladont'}
        class:toast-nagrade-kolekcija={redak.vrsta === 'kolekcija'}
        class:toast-nagrade-kategorija={redak.vrsta === 'kategorija'}
        class:toast-nagrade-potez={redak.vrsta === 'potez'}
        class:toast-nagrade-eliminacija={redak.vrsta === 'eliminacija'}
        class:toast-nagrade-pobjeda={redak.vrsta === 'pobjeda'}
      >{redak.tekst}</p>
    {/each}
    <button
      type="button"
      class="toast-nagrade-zatvori"
      aria-label="Zatvori obavijest"
      onclick={() => primijeniToastNagrade(zatvoriToastNagrade())}
    >×</button>
    {#key `${toastNagrade.dogadajId}-${toastNagrade.istekMs}`}
      <OdbrojavanjeObavijesti
        trajanjeMs={Math.max(
          1,
          (toastNagrade.istekMs ?? Date.now() + trajanjeToastaNagrade(toastNagrade.sadrzaj)) - Date.now(),
        )}
      />
    {/key}
  </div>
{/if}
{#if KonfetiKomponenta && stanje.intenzitetKonfetaIskustva && !potiskivanjeProlaznih}
  {#key stanje.oznakaKonfetaIskustva}
    <KonfetiKomponenta intenzitet={stanje.intenzitetKonfetaIskustva} />
  {/key}
{/if}
{#if KonfetiKomponenta && prikaziKonfetiRezultata}
  <KonfetiKomponenta intenzitet="veliki" />
{/if}
{#if prikazRutePartije === 'zavrsena_info'}
  <div class="zavrsni-header"><Header /></div>
  <section class="partija-zavrsena-info" data-testid="partija-zavrsena-info" aria-labelledby="partija-zavrsena-naslov">
    <h1 id="partija-zavrsena-naslov" class="page-title">Ova partija je završena.</h1>
    <p>Ovu partiju više nije moguće nastaviti. Vrati se na naslovnu i započni novu igru.</p>
    <a href="/" class="igraj-opet-gumb" onclick={napustiNakonZavrsetkaNaNaslovnu}>Povratak na naslovnu</a>
  </section>
{:else if prikazRutePartije === 'rezultati' && stanje.kraj}
  <div class="zavrsni-header"><Header /></div>
  {#if jeIzazov}
    {#if RezultatIzazovaKomponenta}
      <RezultatIzazovaKomponenta
        kraj={stanje.kraj}
        challengeId={izazovChallengeId}
        goalProgress={stanje.goalProgress}
        terminalStatus={stanje.izazovTerminal?.status ?? null}
        terminalReason={stanje.izazovTerminal?.reason ?? null}
        gameWon={stanje.izazovTerminal?.gameWon ?? null}
        odbijenaRijec={odbijenaRijecZaIzazov}
        mojIgracId={stanje.mojIgracId}
        {brojSanducicSazetka}
      />
    {:else}
      <section class="zavrsni-chunk-mjesto" aria-busy={zavrsniChunkUcitavanje} aria-live="polite">
        {#if zavrsniChunkGreske.rezultatIzazova}
          <p>Rezultat izazova nije učitan.</p>
          <button type="button" onclick={() => void ponoviKriticneZavrsneChunkove()}>Pokušaj ponovo</button>
        {:else}
          <p>Učitavanje rezultata…</p>
        {/if}
      </section>
    {/if}
    {#if PanelPrijavaRijeciKomponenta && !jeTutorial}
      <PanelPrijavaRijeciKomponenta
        partijaId={partijaId!}
        istaknutoZaglavlje={true}
        potezi={lokalniPoteziZaPrijavu}
        {odbijeneRijeci}
        bind:prijavljeneOdbijene={prijavljeneOdbijeneRijeci}
        {prijavaOdbijeneUTijeku}
        bind:brojDodavanje={brojPrijavaDodavanje}
        bind:limitDodavanjeDosegnut
        onPrijaviOdbijenu={(rijec: string) => prijaviOdbijenuRijec(rijec, true)}
        ucitavanje={ucitavanjePotezaPrijava}
        greska={greskaPotezaPrijava}
        imaJos={imaJosPotezaPrijava}
        naUcitajJos={() => void ucitajPotezeZaPrijavu(true)}
        naOtvori={() => void ucitajPotezeZaPrijavu(false)}
        otvorenoPocetno={true}
      />
    {:else}
      <section class="zavrsni-chunk-mjesto" aria-busy={zavrsniChunkUcitavanje}>
        {#if zavrsniChunkGreske.panelRijeci}
          <p>Panel prijave riječi nije učitan.</p>
          <button type="button" onclick={() => void ponoviKriticneZavrsneChunkove()}>Pokušaj ponovo</button>
        {:else}
          <p>Učitavanje prijave riječi…</p>
        {/if}
      </section>
    {/if}
    <div class="kraj-donje-praznine" aria-hidden="true"></div>
  {:else}
  <h2>{jeTutorial ? 'Tutorial završen' : jeTrening ? 'Kraj treninga' : 'Završni poredak'}</h2>
  {#if jeTutorial}
    <p class="privatna-obavijest" data-testid="tutorial-zavrsetak">{PORUKE.tutorialZavrsetak}</p>
    <div class="kraj-akcije">
      <a href="/red?mod=tri_igraca&pravila=klasicni" class="igraj-opet-gumb">Igraj sada</a>
      <a href="/ljestvice" class="sporedni-gumb">Ljestvice</a>
    </div>
  {:else if jeTrening}
    <p class="trening-ishod" data-testid="trening-ishod">
      {treningPobjeda ? 'Pobjeda' : 'Poraz'}
    </p>
    {#if IskustvoPartijeKomponenta && stanje.kraj.mojeIskustvo}
      <IskustvoPartijeKomponenta
        obracun={stanje.kraj.mojeIskustvo}
        ukupnoIskustvo={stanje.kraj.ukupnoIskustvo ?? null}
        dnevniXp={stanje.kraj.dnevniCiljTreninga?.xpAwarded ?? null}
        dnevniXpNominal={stanje.kraj.dnevniCiljTreninga?.xpNominal ?? null}
        dnevniXpNatpis="XP dnevnog cilja treninga"
      />
    {:else if IskustvoPartijeKomponenta && stanje.kraj.ukupnoIskustvo}
      <IskustvoPartijeKomponenta
        ukupnoIskustvo={stanje.kraj.ukupnoIskustvo}
        dnevniXp={stanje.kraj.dnevniCiljTreninga?.xpAwarded ?? null}
        dnevniXpNominal={stanje.kraj.dnevniCiljTreninga?.xpNominal ?? null}
        dnevniXpNatpis="XP dnevnog cilja treninga"
      />
    {:else if IskustvoPartijeKomponenta && (stanje.kraj.dnevniCiljTreninga?.xpAwarded ?? 0) > 0}
      <IskustvoPartijeKomponenta
        dnevniXp={stanje.kraj.dnevniCiljTreninga?.xpAwarded ?? null}
        dnevniXpNominal={stanje.kraj.dnevniCiljTreninga?.xpNominal ?? null}
        dnevniXpNatpis="XP dnevnog cilja treninga"
        forsirajUkupno={stanje.kraj.dnevniCiljTreninga?.xpAwarded ?? 0}
      />
    {:else if stanje.kraj.mojeIskustvo || stanje.kraj.ukupnoIskustvo}
      <section class="zavrsni-chunk-mjesto" aria-busy={zavrsniChunkUcitavanje} aria-live="polite">
        {#if zavrsniChunkGreske.iskustvo}
          <p>Pregled iskustva nije učitan.</p>
          <button type="button" onclick={() => void ponoviKriticneZavrsneChunkove()}>Pokušaj ponovo</button>
        {:else}
          <p>Učitavanje iskustva…</p>
        {/if}
      </section>
    {/if}
    <p class="privatna-obavijest" data-testid="trening-bonus-xp">
      {tekstBonusaPobjedeTreninga({ pobjeda: treningPobjeda, bonusXp: treningBonusXp })}
    </p>
    {#if stanje.kraj.dnevniCiljTreninga?.ispunjen}
      <p class="privatna-obavijest" data-testid="trening-dnevni-cilj-kraj">
        {#if stanje.kraj.dnevniCiljTreninga.upravoIspunjen && stanje.kraj.dnevniCiljTreninga.xpAwarded > 0}
          Dnevni cilj treninga ispunjen · +{stanje.kraj.dnevniCiljTreninga.xpAwarded} XP
        {:else if stanje.kraj.dnevniCiljTreninga.upravoIspunjen}
          Dnevni cilj treninga ispunjen
        {:else}
          Današnji trening je već odrađen
        {/if}
      </p>
    {/if}
    <p class="privatna-obavijest" data-testid="trening-obavijest">
      Trening nije natjecateljska igra: XP, kolekcija i dostignuća riječi se bilježe, ali bez bodova, ranga, forme i ljestvice.
    </p>
  {:else if stanje.kraj.jePrivatna || stanje.jePrivatna}
    <p class="privatna-obavijest">
      🔒 Prijateljska privatna igra (bodovi nisu dodijeljeni i ne utječu na ljestvicu).
    </p>
  {/if}
  {@const modZavrsnePartije = stanje.kraj.mod ?? stanje.mod ?? 'cetiri_igraca'}
  <ol class="plasmani-lista">
    {#each [...stanje.kraj.plasmani].sort((a, b) => a.plasman - b.plasman) as igrac (igrac.igracId)}
      {@const ocjenaIgraca = igrac.ocjenaIgre ?? (igrac.igracId === stanje.mojIgracId ? stanje.kraj.mojaOcjenaIgre : null)}
      <li class:pobjednik={igrac.plasman === 1}>
        <span class="plasman-broj">{igrac.plasman}.</span>
        <span class="plasman-ime">
          <span class="plasman-ime-redak">
            {#if igrac.igracId === stanje.mojIgracId}
              <a href="/profil" class="nadimak">{igrac.nadimak}</a>
              <span class="oznaka-ti" aria-label="To si ti">TI</span>
            {:else if igrac.jeBot}
              <span class="nadimak"><NadimakBota nadimak={igrac.nadimak} /></span>
            {:else if igrac.javniProfil}
              <a href={`/profil/javni/${igrac.igracId}`} class="nadimak">{igrac.nadimak}</a>
            {:else}
              <span class="nadimak">{igrac.nadimak}</span>
            {/if}
            {#if igrac.jeBot && !jeJavna}
              {@const tezinaBota = nazivTezineBotaZaPrikaz(igrac.profilBota)}
              {#if tezinaBota}
                <span class="oznaka-statusa oznaka-tezine-bota">{tezinaBota}</span>
              {/if}
            {:else if !igrac.jeBot && !igrac.javniProfil && igrac.igracId !== stanje.mojIgracId && !nadimakJeVecGost(igrac.nadimak)}
              <span class="oznaka-statusa">Gost</span>
            {/if}
          </span>
          {#if ocjenaIgraca !== null && ocjenaIgraca !== undefined}
            <span class="plasman-ocjena" aria-label={`Ocjena: ${ocjenaIgraca} od 5 zvjezdica`}>
              {#each Array.from({ length: 5 }, (_, indeks) => indeks < ocjenaIgraca) as ispunjena}
                <img src={ispunjena ? '/ikone/27-zvjezdica-puna.webp' : '/ikone/26-zvjezdica-prazna.webp'} alt="" aria-hidden="true" />
              {/each}
            </span>
          {/if}
        </span>
        <span class="plasman-bodovi">
          {#if jeTrening || jeTutorial}{igrac.plasman === 1 ? 'Pobjeda' : 'Poraz'}{:else}{igrac.bodovi} bodova{#if modZavrsnePartije === 'cetiri_igraca'}{' '}({igrac.eliminacije} elim.){/if}{/if}
        </span>
      </li>
    {/each}
  </ol>
  {#if jeTutorial}
    <!-- Akcije tutoriala već su iznad poretka. -->
  {:else if jeTrening}
    {@const putanjaTreninga = putanjaPonovneIgre(stanje.kraj.mod ?? stanje.mod, stanje.kraj.pravila ?? stanje.pravila, 'trening', treningProfileId)}
    {@const putanjaTeze = treningSljedecaTezina
      ? putanjaZagrijavanjaBotova(treningBrojBotova, treningSljedecaTezina)
      : null}
    {@const natpisTeze = treningProfileId && treningSljedecaTezina
      ? `Probaj ${nazivSljedeceTezineTreninga(treningProfileId)}`
      : null}
    <TreningZavrsetakAkcije
      putanjaRetry={putanjaTreninga}
      {putanjaTeze}
      {natpisTeze}
      putanjaBrzeIgre={putanjaBrzeIgre()}
      tekstDijeljenja={tekstDijeljenjaZavrsetka}
      dijeljenjeOnemoguceno={cekaPotezeZaDijeljenje}
      onRetry={(event) => napustiNakonZavrsetkaNaPutanju(putanjaTreninga, event)}
      onTeza={putanjaTeze
        ? (event) => napustiNakonZavrsetkaNaPutanju(putanjaTeze, event)
        : undefined}
      onBrzaIgra={napustiTreningNaBrzuIgru}
      onPovratak={napustiNakonZavrsetkaNaNaslovnu}
    />
    <OnboardingSljedeciKoraci
      kontekst="trening"
      izvor="zavrsetak_treninga"
      igracId={stanje.mojIgracId}
      partijaId={stanje.partijaId ?? stanje.kraj.partijaId}
      odigraneJavne={stanjeProfila.profil?.odigraneJavne}
      metrikeMisijaGosta={stanje.kraj.metrikeMisijaGosta ?? null}
      onOdlazak={(putanja, event) => napustiNakonZavrsetkaNaPutanju(putanja, event)}
    />
  {:else if stanje.kraj.jePrivatna || stanje.jePrivatna}
    {@const kodSobe = stanje.kraj.kodSobe ?? stanje.kodSobe}
    {@const putanjaSobe = kodSobe ? `/soba/${kodSobe}` : '/soba/kreiraj'}
    <div class="kraj-akcije">
      <a
        href={putanjaSobe}
        class="igraj-opet-gumb"
        onclick={(event) => napustiNakonZavrsetkaNaPutanju(putanjaSobe, event)}
      >Igraj ponovno</a>
      <a href="/" class="sporedni-gumb" onclick={napustiNakonZavrsetkaNaNaslovnu}>Povratak na naslovnu</a>
      <GumbPodijeli
        tekst={tekstDijeljenjaZavrsetka}
        natpis="Podijeli rezultat"
        vrsta="partija"
        izvor="zavrsetak_partije"
        onemogucen={cekaPotezeZaDijeljenje}
      />
    </div>
    <OnboardingSljedeciKoraci
      kontekst="privatna"
      {kodSobe}
      izvor="zavrsetak_partije"
      igracId={stanje.mojIgracId}
      partijaId={stanje.partijaId ?? stanje.kraj.partijaId}
      odigraneJavne={stanjeProfila.profil?.odigraneJavne}
      metrikeMisijaGosta={stanje.kraj.metrikeMisijaGosta ?? null}
      onOdlazak={(putanja, event) => napustiNakonZavrsetkaNaPutanju(putanja, event)}
    />
  {:else}
    {@const putanjaJavne = putanjaPonovneIgre(stanje.kraj.mod ?? stanje.mod, stanje.kraj.pravila ?? stanje.pravila, 'javna')}
    <div class="kraj-akcije">
      <a
        href={putanjaJavne}
        class="igraj-opet-gumb"
        onclick={(event) => napustiNakonZavrsetkaNaPutanju(putanjaJavne, event)}
      >Igraj opet</a>
      <a href="/" class="sporedni-gumb" onclick={napustiNakonZavrsetkaNaNaslovnu}>Povratak na naslovnu</a>
      <GumbPodijeli
        tekst={tekstDijeljenjaZavrsetka}
        natpis="Podijeli rezultat"
        vrsta="partija"
        izvor="zavrsetak_partije"
        onemogucen={cekaPotezeZaDijeljenje}
      />
    </div>
    <OnboardingSljedeciKoraci
      kontekst="javna"
      izvor="zavrsetak_partije"
      igracId={stanje.mojIgracId}
      partijaId={stanje.partijaId ?? stanje.kraj.partijaId}
      odigraneJavne={stanje.kraj.mojDnk?.odigrano ?? stanjeProfila.profil?.odigraneJavne}
      metrikeMisijaGosta={stanje.kraj.metrikeMisijaGosta ?? null}
      onOdlazak={(putanja, event) => napustiNakonZavrsetkaNaPutanju(putanja, event)}
    />
  {/if}
  {#if !jeTrening && !jeTutorial}
  <section class="ocjena-igre-zavrsna" aria-label="Ocjena igre">
    {#if stanje.kraj.jePrivatna || stanje.jePrivatna}
      <span>Ocjena igre se ne računa u privatnoj sobi.</span>
    {:else if stanje.kraj.mojaOcjenaIgre === null || stanje.kraj.mojaOcjenaIgre === undefined}
      <span>Ocjena igre nije dostupna za ovu igru.</span>
    {:else}
      <strong>Tvoja ocjena</strong>
      <span class="ocjena-zvjezdice" aria-label={`Moja ocjena: ${stanje.kraj.mojaOcjenaIgre} od 5 zvjezdica`}>
        {#each Array.from({ length: 5 }, (_, indeks) => indeks < (stanje.kraj?.mojaOcjenaIgre ?? 0)) as ispunjena}
          <img src={ispunjena ? '/ikone/27-zvjezdica-puna.webp' : '/ikone/26-zvjezdica-prazna.webp'} alt="" aria-hidden="true" />
        {/each}
      </span>
      <PojamPomoc
        opis="Ocjena igre gleda tvoj učinak u ovoj igri (riječi, bodovi, eliminacije). Ne mijenja bodove ni rang, nego utječe na dodatni XP. Pobjeda daje 5 zvjezdica."
        id="ocjena-partije-pomoc"
      />
    {/if}
  </section>
  {/if}
  {#if !jeTrening}
    {#if IskustvoPartijeKomponenta && stanje.kraj.mojeIskustvo}
      <IskustvoPartijeKomponenta obracun={stanje.kraj.mojeIskustvo} ukupnoIskustvo={stanje.kraj.ukupnoIskustvo ?? null} />
    {:else if IskustvoPartijeKomponenta && stanje.kraj.ukupnoIskustvo}
      <IskustvoPartijeKomponenta ukupnoIskustvo={stanje.kraj.ukupnoIskustvo} />
    {:else if stanje.kraj.mojeIskustvo || stanje.kraj.ukupnoIskustvo}
      <section class="zavrsni-chunk-mjesto" aria-busy={zavrsniChunkUcitavanje} aria-live="polite">
        {#if zavrsniChunkGreske.iskustvo}
          <p>Pregled iskustva nije učitan.</p>
          <button type="button" onclick={() => void ponoviKriticneZavrsneChunkove()}>Pokušaj ponovo</button>
        {:else}
          <p>Učitavanje iskustva…</p>
        {/if}
      </section>
    {/if}
  {/if}
  {#if NapredakMisijaKomponenta && stanje.kraj.promjeneMisija && stanje.kraj.promjeneMisija.length > 0}
    <NapredakMisijaKomponenta
      promjene={stanje.kraj.promjeneMisija}
      izvor={jeTrening ? 'zavrsetak_treninga' : 'zavrsetak_partije'}
    />
  {:else if stanje.kraj.metrikeMisijaGosta}
    <section class="gost-misije-kraj" aria-labelledby="gost-misije-kraj-naslov">
      <h3 id="gost-misije-kraj-naslov">Misije</h3>
      <p>Napredak je spremljen na ovom uređaju. Registriraj se da sačuvaš napredak i preuzmeš XP.</p>
      <p><a href="/misije">Pogledaj misije</a></p>
    </section>
  {/if}
  {#if stanje.kraj.pohvale && stanje.kraj.pohvale.length > 0}
    <section class="pohvale-igre" aria-labelledby="pohvale-igre-naslov">
      <h3 id="pohvale-igre-naslov">Pohvale ove igre</h3>
      <ul class="pohvale-igre-lista">
        {#each stanje.kraj.pohvale as pohvala (pohvala.vrsta)}
          <li>
            {#if pohvala.vrsta === 'najduzi_niz'}
              Najdulji niz bez greške u ovoj igri: <strong>{pohvala.vrijednost} {pohvala.vrijednost === 1 ? 'riječ' : 'riječi'}</strong>
            {:else}
              Najviše ostvarenog XP-a u ovoj igri: <strong>{pohvala.vrijednost}</strong>
            {/if}
            {#if pohvala.dijeljenoPrvoMjesto}
              <span class="pohvale-igre-dijeljeno">Dijeljeno prvo mjesto</span>
            {/if}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
  {#if stanje.kraj.novaDostignuca.length > 0}
    <section class="zavrsna-dostignuca" aria-labelledby="zavrsna-dostignuca-naslov">
      <h3 id="zavrsna-dostignuca-naslov">{jeTrening ? 'Dostignuće treninga' : 'Dostignuća otključana u ovoj igri'}</h3>
      <div class="zavrsna-dostignuca-mrezica">
        {#each stanje.kraj.novaDostignuca as dostignuce (dostignuce.id)}
          <ZavrsnoDostignuceKartica
            id={dostignuce.id}
            novaRazina={dostignuce.novaRazina}
            maksimalnaRazina={dostignuce.maksimalnaRazina}
            ostvarenost={ostvarenostZavrsetka[`${dostignuce.id}:${dostignuce.novaRazina}`]}
          />
        {/each}
      </div>
    </section>
  {/if}
  {#if stanje.kraj.mojNiz || stanje.kraj.mojaForma}
    {@const modNiza = stanje.kraj.mod ?? stanje.mod ?? 'cetiri_igraca'}
    <section class="zavrsni-niz" aria-labelledby="zavrsni-niz-naslov">
      <h3 id="zavrsni-niz-naslov">Forma</h3>
      {#if stanje.kraj.mojaForma?.naziv}
        <p class="trenutna-forma">Trenutna forma: <strong>{stanje.kraj.mojaForma.naziv}</strong></p>
      {:else if stanje.kraj.mojaForma}
        <p class="trenutna-forma">Trenutna forma: <strong>{stanje.kraj.mojaForma.status === 'prikupljanje' ? 'Prikupljanje podataka' : 'Početna procjena'}</strong></p>
      {/if}
      {#if stanje.kraj.mojNiz}
        <p>Niz pobjeda: <strong>{stanje.kraj.mojNiz.poslije}</strong> · Najbolji niz: <strong>{stanje.kraj.mojNiz.najbolji}</strong></p>
        {#if stanje.kraj.mojNiz.poslije > 1}
          <p>Sljedeća pobjeda donosi <strong>+{bonusPobjednickogNiza(stanje.kraj.mojNiz.poslije + 1, modNiza)} % XP</strong>.</p>
        {/if}
      {/if}
      {#if stanje.kraj.mojaForma && stanje.kraj.mojaForma.rezultati.length > 0}
        <div class="zavrsna-mini-povijest" aria-label="Zadnjih rezultata">
          <strong>Zadnjih {stanje.kraj.mojaForma.rezultati.length} igara</strong>
          <div class="zavrsni-rezultati">
            {#each [...stanje.kraj.mojaForma.rezultati].reverse() as rezultat}
              <span
                class:pobjeda={rezultat.plasman === 1}
                class:poraz={rezultat.plasman !== 1}
                aria-label={modNiza === 'dva_igraca' ? (rezultat.plasman === 1 ? 'Pobjeda' : 'Poraz') : `${rezultat.plasman}. mjesto`}
              >{modNiza === 'dva_igraca' ? (rezultat.plasman === 1 ? '✓' : '×') : rezultat.plasman}</span>
            {/each}
          </div>
        </div>
      {/if}
    </section>
  {/if}
  {#if KaladontDnkKomponenta && stanje.kraj.mojDnk}
    <KaladontDnkKomponenta
      prije={stanje.kraj.mojDnk.prije}
      poslije={stanje.kraj.mojDnk.poslije}
      odigrano={stanje.kraj.mojDnk.odigrano}
      otkljucan={stanje.kraj.mojDnk.otkljucan}
      upravoOtkljucan={stanje.kraj.mojDnk.upravoOtkljucan}
      preostaloDoOtkljucavanja={stanje.kraj.mojDnk.preostaloDoOtkljucavanja}
      mod={stanje.kraj.mod ?? stanje.mod ?? 'cetiri_igraca'}
    />
  {/if}
  {#if prikaziNapredakTituleNaZavrsetku({
    fazaRezultati: prikazRutePartije === 'rezultati',
    jeTutorial,
    jeTrening,
    jePrivatna: Boolean(stanje.kraj.jePrivatna || stanje.jePrivatna),
    jeIzazov,
    odigrano: stanje.kraj.mojDnk?.odigrano,
  })}
    <NapredakTituleZavrsetak odigraneJavne={stanje.kraj.mojDnk?.odigrano} />
  {/if}
  {#if stanje.kraj.kolekcija && (stanje.kraj.kolekcija.dodaneKategorije.length > 0 || (!jeTrening && !jeIzazov))}
    {@const kolekcija = stanje.kraj.kolekcija}
    <section class="zavrsna-kolekcija" aria-labelledby="zavrsna-kolekcija-naslov">
      <h3 id="zavrsna-kolekcija-naslov">Kolekcija riječi</h3>
      <div class="zavrsna-kolekcija-napredak">
        <div>
          <span>Trenutna razina</span>
          <strong>{kolekcija.trenutnaRazina}</strong>
        </div>
        <div>
          <span>Ukupno otključanih riječi</span>
          <strong>{kolekcija.ukupnoOtkljucano} / {kolekcija.ukupnoDostupno}</strong>
        </div>
      </div>
      {#if kolekcija.sljedecaRazina}
        <p class="zavrsna-kolekcija-sljedeca">
          Nakon dodavanja {kolekcija.doSljedece} riječi u kolekciju, otključat ćeš kolekcijsku razinu {kolekcija.sljedecaRazina}.
        </p>
      {/if}
      {#if kolekcija.dodaneKategorije.length > 0}
        {@const ukupnoDodano = kolekcija.dodaneKategorije.reduce((zbroj, stavka) => zbroj + stavka.broj, 0)}
        <div class="zavrsna-kolekcija-dodano">
          <h4>Riječi dodane u kolekciju <span>+{ukupnoDodano}</span></h4>
          <div class="zavrsna-kolekcija-kategorije">
            {#each kolekcija.dodaneKategorije as stavka}
              <button type="button" onclick={() => (otvorenaKolekcijaKategorija = stavka.vrsta)}>
                +{stavka.broj} {naziviKategorijaKolekcije[stavka.vrsta] ?? stavka.vrsta}
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </section>
    {#if otvorenaKolekcijaKategorija}
      {@const stavka = kolekcija.dodaneKategorije.find((kategorija) => kategorija.vrsta === otvorenaKolekcijaKategorija)}
      {#if stavka}
        <div class="kolekcija-modal-pozadina" role="presentation" onclick={() => (otvorenaKolekcijaKategorija = null)}>
          <dialog open class="kolekcija-modal" aria-labelledby="kolekcija-modal-naslov" onclick={(event) => event.stopPropagation()} onkeydown={(event) => event.key === 'Escape' && (otvorenaKolekcijaKategorija = null)}>
            <button type="button" class="kolekcija-modal-zatvori" aria-label="Zatvori popis riječi" onclick={() => (otvorenaKolekcijaKategorija = null)}>×</button>
            <h3 id="kolekcija-modal-naslov">{naziviKategorijaKolekcije[stavka.vrsta] ?? stavka.vrsta}</h3>
            <p>Riječi dodane u kolekciju u ovoj igri:</p>
            <ul class="kolekcija-modal-rijeci">
              {#each stavka.rijeci as rijec}
                {@const oznake = oznakeZaRijecKolekcije(rijec, kolekcija.oznakeNovihRijeci)}
                {@const labelDuljine = nazivOznakeDuljine(oznake?.duljina)}
                {@const labelRijetkosti = nazivOznakeRijetkosti(oznake?.rijetkost)}
                <li>
                  <span class="kolekcija-modal-lema">{rijec}</span>
                  {#if oznake?.odigraniOblik}
                    <span class="kolekcija-modal-oblik">Odigrani oblik: {oznake.odigraniOblik}</span>
                  {/if}
                  {#if labelDuljine || labelRijetkosti}
                    <span class="kolekcija-modal-oznake">
                      {#if labelDuljine}<span class="kolekcija-oznaka">{labelDuljine}</span>{/if}
                      {#if labelRijetkosti}<span class="kolekcija-oznaka">{labelRijetkosti}</span>{/if}
                    </span>
                  {/if}
                </li>
              {/each}
            </ul>
          </dialog>
        </div>
      {/if}
    {/if}
  {/if}
  {#if brojSanducicSazetka > 0}
    <p class="sanducic-zavrsni-sazetak">
      <img src="/ikone/81-mailbox.webp" alt="" aria-hidden="true" width="28" height="28" />
      <span>{tekstZavrsnogSazetka(brojSanducicSazetka)}</span>
      <a href="/obavijesti">Otvori</a>
    </p>
  {/if}
  {#if prikaziGostRegistracijuNaZavrsetku}
    <p class="gost-poruka">
      Ova statistika je spremljena lokalno u ovom pregledniku. Registriraj se da je zadržiš zauvijek!
    </p>
    <a
      href="/registracija"
      onclick={() => {
        zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'zavrsetak_partije' });
        if (jeTutorial) zabiljeziUmamiDogadjaj('tutorial-auth', { vrsta: 'signup', mjesto: 'post_tutorial' });
      }}
    >Registriraj se</a>
  {/if}
  {#if PanelPrijavaRijeciKomponenta && !jeTutorial}
    <PanelPrijavaRijeciKomponenta
      partijaId={partijaId!}
      potezi={lokalniPoteziZaPrijavu}
      {odbijeneRijeci}
      bind:prijavljeneOdbijene={prijavljeneOdbijeneRijeci}
      {prijavaOdbijeneUTijeku}
      bind:brojDodavanje={brojPrijavaDodavanje}
      bind:limitDodavanjeDosegnut
      onPrijaviOdbijenu={(rijec: string) => prijaviOdbijenuRijec(rijec, true)}
      ucitavanje={ucitavanjePotezaPrijava}
      greska={greskaPotezaPrijava}
      imaJos={imaJosPotezaPrijava}
      naUcitajJos={() => void ucitajPotezeZaPrijavu(true)}
      naOtvori={() => void ucitajPotezeZaPrijavu(false)}
      otvorenoPocetno={true}
    />
  {:else}
    <section class="zavrsni-chunk-mjesto" aria-busy={zavrsniChunkUcitavanje}>
      {#if zavrsniChunkGreske.panelRijeci}
        <p>Panel prijave riječi nije učitan.</p>
        <button type="button" onclick={() => void ponoviKriticneZavrsneChunkove()}>Pokušaj ponovo</button>
      {:else}
        <p>Učitavanje prijave riječi…</p>
      {/if}
    </section>
  {/if}
  {#if !jeTrening && igraciZaPrijavu.length > 0}
    {#if PanelPrijavaIgracaKomponenta}
      <PanelPrijavaIgracaKomponenta partijaId={partijaId!} igraci={igraciZaPrijavu} otvorenoPocetno={true} />
    {:else}
      <section class="panel-prijava-igraca-ucitavanje">
        <button
          type="button"
          class="naslov"
          aria-expanded="false"
          disabled={panelIgracaUcitavanje}
          onclick={() => void otvoriPanelPrijavaIgraca()}
        >
          <span>Prijavi igrača radi pogrdnog nadimka</span>
          <span aria-hidden="true">{panelIgracaUcitavanje ? '…' : '+'}</span>
        </button>
        {#if zavrsniChunkGreske.panelIgraca}
          <p class="greska" role="alert">Panel nije učitan. Pokušaj ponovo.</p>
        {/if}
      </section>
    {/if}
  {/if}
  <div class="kraj-donje-praznine" aria-hidden="true"></div>
  {/if}
{:else if prikazRutePartije === 'aktivna' || prikazRutePartije === 'zavrsni_tijek'}
  {#if BotDebugPanelKomponenta}
    <BotDebugPanelKomponenta vidljiv={botDebugVidljiv} />
  {:else if botDebugVidljiv}
    <button
      type="button"
      class="bot-debug-gumb-ucitavanje"
      disabled={botDebugUcitavanje}
      onclick={() => void otvoriBotDebugPanel()}
    >
      {botDebugUcitavanje ? 'Bot debug…' : 'Bot debug'}
    </button>
  {/if}
  <div class="aktivna-partija-sadrzaj">
  {#if potvrdenMobilni === true}
    <div
      class="mobilna-greska-slot"
      class:mobilna-greska-slot--prazan={!mobilnaGreska}
      data-testid="mobilna-greska-slot"
    >
      {#if mobilnaGreska}
        {#key mobilnaGreska.requestId}
          <MobilnaGreskaPoteza
            id="mobilna-greska-poteza-tekst"
            tekst={mobilnaGreska.tekst}
            startedAt={mobilnaGreska.startedAt}
            expiresAt={mobilnaGreska.expiresAt}
            sadaMs={mobilnaGreskaSadaMs}
            porukaPrijave={porukaNeuspjelaPrijava}
            prijava={!jeTutorial && smijePrijavitiOdbijenuUzGresku(mobilnaGreska.kod) && odbijenaNepostojecaRijec
              ? {
                  natpis: natpisPrijaveOdbijene(odbijenaNepostojecaRijec),
                  onemogucen: natpisPrijaveOdbijene(odbijenaNepostojecaRijec) !== TEKST_PRIJAVI_ODBIJENU,
                }
              : null}
            onPritisakPrijave={() => zadrziMobilnuGresku(2000)}
            onPrijavi={() => {
              if (odbijenaNepostojecaRijec) void prijaviOdbijenuUzGresku(odbijenaNepostojecaRijec);
            }}
          />
        {/key}
      {/if}
    </div>
  {/if}
  <div
    class="mobilni-gameplay-host"
    class:mobilni-gameplay-host--aktivan={potvrdenMobilni === true}
    bind:this={mobilniGameplayHost}
    onpointerdown={naDodirMobilnogGameplaya}
    onclick={naDodirMobilnogGameplaya}
  >
  <div class="mobilni-scroll">
  {#if potvrdenMobilni === true}
    <div class="mobilna-greska-rezerva" aria-hidden="true"></div>
  {/if}
  {#if !gameplayZavrsen && !stanje.sustavBiraRijec && !fazaDokaza && !jePocetniPrijelaz && potvrdenMobilni !== true}
    <div class="mobilni-trazena-iznad">
      {@render karticaTrazenaSlova()}
    </div>
  {/if}
  {#if koristiKompaktniMobilniStol}
  <MobilniStol
    sjedala={prikazanaSjedala}
    brojStupaca={zakljucaniBrojSjedala?.broj ?? 4}
    mojIgracId={stanje.mojIgracId}
    aktivniIgracId={stanje.dokaz?.autorId ?? stanje.naPotezuId}
    fazaAktivnogPrikaza={fazaAktivnogPrikazaMobilni}
    eliminiranIds={eliminiraniIdsMobilni}
    pobjednikId={
      stanje.kraj !== null && !(jeTrening && jeEliminiran)
        ? (pobjednikPartije()?.igracId ?? null)
        : null
    }
    timerKontekst={{
      istekIso: stanje.istekPotezaIso,
      serverVrijemeIso: stanje.serverVrijemeIso,
      trajanjeSek: stanje.trajanjePotezaSek,
      partijaId: stanje.partijaId ?? '',
      turnToken: stanje.turnToken,
    }}
    {lokalniNaPotezuZaPredIstek}
    {izbornikPrijaveIgracaId}
    prijavljeniIgraci={prijavljeniIgraci}
    prijavaUTijeku={prijavaIgracaUTijeku}
    onOtvoriPrijavu={(igracId, event) => otvoriIzbornikPrijaveIgraca(igracId, event)}
    onPrijavi={(igracId) => void prijaviIgraca(igracId)}
    {slikaSjedala}
    {promijeniNemirAvatara}
    {jeTrening}
    aktivnaFaza={aktivnaFazaGameplaya}
    lokalniNaPotezu={lokalniNaPotezuZaIndikator}
    botRazmislja={botJeNaPotezu}
  />
  {:else if prikazanaSjedala.length > 0}
  <ul
    class="igraci-red"
    class:dvoboj={prikazanaSjedala.length === 2}
    class:troboj={prikazanaSjedala.length === 3}
  >
      {#each prikazanaSjedala as sjedalo (sjedalo.igracId)}
      {@const eliminacija = eliminacijaIgraca(sjedalo.igracId)}
      {@const pobjednik =
        !eliminacija &&
        stanje.kraj !== null &&
        !(jeTrening && jeEliminiran) &&
        pobjednikPartije()?.igracId === sjedalo.igracId}
      {@const aktivno = !stanje.sustavBiraRijec && !gameplayZavrsen && !eliminacija && sjedalo.igracId === stanje.naPotezuId}
      <li
        data-igrac-id={sjedalo.igracId}
        class:naPotezu={aktivno}
        class:eliminiran={Boolean(eliminacija)}
        class:izbornik-otvoren={(sjedalo.igracId === stanje.mojIgracId && jeOtvorenIzbornikReakcija) || izbornikPrijaveIgracaId === sjedalo.igracId}
        aria-current={aktivno ? 'true' : undefined}
      >
        <span
          class="red-label"
          class:vidljiv={aktivno || Boolean(eliminacija) || pobjednik}
          class:ispao={Boolean(eliminacija)}
          class:lokalni-red={aktivno && aktivnaFazaGameplaya && sjedalo.igracId === stanje.mojIgracId}
        >
          {tekstLabeleBotSjedala({
            botRazmislja: botJeNaPotezu,
            aktivno,
            jeBot: sjedalo.jeBot === true,
            zadaniTekst: tekstDesktopLabeleSjedala({
              aktivnaFaza: aktivnaFazaGameplaya,
              aktivno,
              jeLokalni: sjedalo.igracId === stanje.mojIgracId,
              eliminiran: Boolean(eliminacija),
              pobjednik,
            }),
          })}
        </span>
        {#if sjedalo.igracId === stanje.mojIgracId}
          {#if jeTrening}
            <div class="vlastito-sjedalo bez-akcije">
              <span class="avatar-s-bubbleom">
                {#if potvrdenMobilni !== true && zadnjiPotezIgraca(sjedalo.igracId)}
                  {#key zadnjiPotezIgraca(sjedalo.igracId)!.rijec}
                    <span
                      class="rijec-oblak"
                      use:prilagodiOblak
                    >{@render trenutnaRijec(zadnjiPotezIgraca(sjedalo.igracId)!.rijec!)}</span>
                  {/key}
                {/if}
                <span class="avatar-omot" class:avatar-nemiran={aktivno && avatarJeNemiran}>
                  {#key odskociAvatara[sjedalo.igracId] ?? 0}
                    <span class="avatar-animacija"><Avatar avatarId={sjedalo.avatarId} avatarConfig={sjedalo.avatarConfig} avatarSlikaHash={sjedalo.jeBot ? null : sjedalo.avatarSlikaHash} rang={sjedalo.rang} gost={sjedalo.jeGost} velicina={72} vanjskaSlika={slikaSjedala(sjedalo.igracId, sjedalo.nadimak, sjedalo.jeBot === true)} /></span>
                  {/key}
                  {#if aktivno && stanje.istekPotezaIso && !gameplayZavrsen}
                    <TimerPrsten istekIso={stanje.istekPotezaIso} serverVrijemeIso={stanje.serverVrijemeIso} trajanjeSek={stanje.trajanjePotezaSek ?? 30} velicina={84} partijaId={stanje.partijaId ?? ''} turnToken={stanje.turnToken} lokalniNaPotezu={lokalniNaPotezuZaPredIstek} pojacan={timerPojacanLokalnogAvatara} {promijeniNemirAvatara} />
                  {/if}
                </span>
              </span>
              <span class="ime-igraca" class:aktivno={aktivno} title={prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak)}>
                <span class="redak-imena">{#if sjedalo.jeBot}<span class="nadimak"><NadimakBota nadimak={sjedalo.nadimak} /></span>{:else}<span class="nadimak">{sjedalo.nadimak}</span>{/if}{#if sjedalo.jeGost}<span class="oznaka-ti" aria-label="To si ti">TI</span>{/if}</span>
                {#if statusSjedala(sjedalo)}
                  <span class="rang-razina">{statusSjedala(sjedalo)}</span>
                {/if}
              </span>
            </div>
          {:else if potiskivanjeProlaznih}
            <div class="vlastito-sjedalo bez-akcije">
              <span class="avatar-s-bubbleom">
                <span class="avatar-omot" class:avatar-nemiran={aktivno && avatarJeNemiran}>
                  {#key odskociAvatara[sjedalo.igracId] ?? 0}
                    <span class="avatar-animacija"><Avatar avatarId={sjedalo.avatarId} avatarConfig={sjedalo.avatarConfig} avatarSlikaHash={sjedalo.jeBot ? null : sjedalo.avatarSlikaHash} rang={sjedalo.rang} gost={sjedalo.jeGost} velicina={72} vanjskaSlika={slikaSjedala(sjedalo.igracId, sjedalo.nadimak, sjedalo.jeBot === true)} /></span>
                  {/key}
                  {#if aktivno && stanje.istekPotezaIso && !gameplayZavrsen}
                    <TimerPrsten istekIso={stanje.istekPotezaIso} serverVrijemeIso={stanje.serverVrijemeIso} trajanjeSek={stanje.trajanjePotezaSek ?? 30} velicina={84} partijaId={stanje.partijaId ?? ''} turnToken={stanje.turnToken} lokalniNaPotezu={lokalniNaPotezuZaPredIstek} pojacan={timerPojacanLokalnogAvatara} {promijeniNemirAvatara} />
                  {/if}
                </span>
              </span>
              <span class="ime-igraca" class:aktivno={aktivno} title={prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak)}>
                <span class="redak-imena">{#if sjedalo.jeBot}<span class="nadimak"><NadimakBota nadimak={sjedalo.nadimak} /></span>{:else}<span class="nadimak">{sjedalo.nadimak}</span>{/if}{#if sjedalo.jeGost}<span class="oznaka-ti" aria-label="To si ti">TI</span>{/if}</span>
                {#if statusSjedala(sjedalo)}
                  <span class="rang-razina">{statusSjedala(sjedalo)}</span>
                {/if}
              </span>
            </div>
          {:else}
            <button
              bind:this={vlastitoSjedaloGumb}
              type="button"
              class="vlastito-sjedalo"
              aria-label="Otvori brze poruke"
              aria-haspopup="menu"
              aria-expanded={jeOtvorenIzbornikReakcija}
              aria-controls="izbornik-brzih-poruka"
              onclick={otvoriIzbornikReakcija}
            >
              <span class="avatar-s-bubbleom">
                {#if zadnjiPotezIgraca(sjedalo.igracId)}
                  {#key zadnjiPotezIgraca(sjedalo.igracId)!.rijec}
                    <span
                      class="rijec-oblak"
                      use:prilagodiOblak
                    >{@render trenutnaRijec(zadnjiPotezIgraca(sjedalo.igracId)!.rijec!)}</span>
                  {/key}
                {/if}
                <span class="avatar-omot" class:avatar-nemiran={aktivno && avatarJeNemiran}>
                  {#key odskociAvatara[sjedalo.igracId] ?? 0}
                    <span class="avatar-animacija"><Avatar avatarId={sjedalo.avatarId} avatarConfig={sjedalo.avatarConfig} avatarSlikaHash={sjedalo.jeBot ? null : sjedalo.avatarSlikaHash} rang={sjedalo.rang} gost={sjedalo.jeGost} velicina={72} vanjskaSlika={slikaSjedala(sjedalo.igracId, sjedalo.nadimak, sjedalo.jeBot === true)} /></span>
                  {/key}
                  {#if aktivno && stanje.istekPotezaIso && !gameplayZavrsen}
                    <TimerPrsten istekIso={stanje.istekPotezaIso} serverVrijemeIso={stanje.serverVrijemeIso} trajanjeSek={stanje.trajanjePotezaSek ?? 30} velicina={84} partijaId={stanje.partijaId ?? ''} turnToken={stanje.turnToken} lokalniNaPotezu={lokalniNaPotezuZaPredIstek} pojacan={timerPojacanLokalnogAvatara} {promijeniNemirAvatara} />
                  {/if}
                </span>
              </span>
              <span class="ime-igraca" class:aktivno={aktivno} title={prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak)}>
                <span class="redak-imena">{#if sjedalo.jeBot}<span class="nadimak"><NadimakBota nadimak={sjedalo.nadimak} /></span>{:else}<span class="nadimak">{sjedalo.nadimak}</span>{/if}{#if sjedalo.jeGost}<span class="oznaka-ti" aria-label="To si ti">TI</span>{/if}</span>
                {#if statusSjedala(sjedalo)}
                  <span class="rang-razina">{statusSjedala(sjedalo)}</span>
                {/if}
              </span>
            </button>
            <div class="reakcije-overlay" aria-live="polite">
              {#each reakcije.filter((reakcija) => reakcija.igracId === sjedalo.igracId) as reakcija (reakcija.id)}
                <span class="reakcija-oblak" role="status">
                  <span aria-hidden="true">{REAKCIJE_EMOJI_PROSIRENE[reakcija.poruka]}</span>
                  {REAKCIJE_TEKST_PROSIRENE[reakcija.poruka]}
                </span>
              {/each}
            </div>
            {#if jeOtvorenIzbornikReakcija}
              <div
                bind:this={izbornikReakcija}
                id="izbornik-brzih-poruka"
                class="izbornik-brzih-poruka"
                role="menu"
                tabindex="-1"
                aria-label="Brze poruke"
                onkeydown={(event) => event.key === 'Escape' && zatvoriIzbornikReakcija(true)}
              >
                {#each BRZE_PORUKE as brzaPoruka, indeks (brzaPoruka.poruka)}
                  <button
                    bind:this={gumbiReakcija[indeks]}
                    type="button"
                    role="menuitem"
                    aria-label={`Pošalji brzu poruku: ${REAKCIJE_TEKST[brzaPoruka.poruka]}`}
                    onclick={() => posaljiReakciju(brzaPoruka.poruka)}
                  >
                    <span aria-hidden="true">{REAKCIJE_EMOJI[brzaPoruka.poruka]}</span>
                    {REAKCIJE_TEKST[brzaPoruka.poruka]}
                  </button>
                {/each}
              </div>
            {/if}
          {/if}
        {:else if sjedalo.igracId.startsWith('racunalo-') || sjedalo.jeBot || jeTrening}
          <div class="tudje-sjedalo bez-akcije">
            <span class="avatar-s-bubbleom">
              {#if potvrdenMobilni !== true && zadnjiPotezIgraca(sjedalo.igracId)}
                {#key zadnjiPotezIgraca(sjedalo.igracId)!.rijec}
                  <span
                    class="rijec-oblak"
                    use:prilagodiOblak
                  >{@render trenutnaRijec(zadnjiPotezIgraca(sjedalo.igracId)!.rijec!)}</span>
                {/key}
              {/if}
              <span class="avatar-omot" class:avatar-nemiran={aktivno && avatarJeNemiran}>
                {#key odskociAvatara[sjedalo.igracId] ?? 0}
                  <span class="avatar-animacija"><Avatar avatarId={sjedalo.avatarId} avatarConfig={sjedalo.avatarConfig} avatarSlikaHash={sjedalo.jeBot ? null : sjedalo.avatarSlikaHash} rang={sjedalo.rang} gost={sjedalo.jeGost} velicina={72} vanjskaSlika={slikaSjedala(sjedalo.igracId, sjedalo.nadimak, sjedalo.jeBot === true)} /></span>
                {/key}
                {#if aktivno && stanje.istekPotezaIso && !gameplayZavrsen}
                  <TimerPrsten istekIso={stanje.istekPotezaIso} serverVrijemeIso={stanje.serverVrijemeIso} trajanjeSek={stanje.trajanjePotezaSek ?? 30} velicina={84} partijaId={stanje.partijaId ?? ''} turnToken={stanje.turnToken} lokalniNaPotezu={lokalniNaPotezuZaPredIstek} {promijeniNemirAvatara} />
                {/if}
              </span>
            </span>
            <span class="ime-igraca" class:aktivno={aktivno} title={prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak)}>
              <span class="redak-imena">{#if sjedalo.jeBot}<span class="nadimak"><NadimakBota nadimak={sjedalo.nadimak} /></span>{:else}<span class="nadimak">{sjedalo.nadimak}</span>{/if}</span>
              {#if statusSjedala(sjedalo)}
                  <span class="rang-razina">{statusSjedala(sjedalo)}</span>
                {/if}
            </span>
          </div>
          {#if !potiskivanjeProlaznih}
            <div class="reakcije-overlay" aria-live="polite">
              {#each reakcije.filter((reakcija) => reakcija.igracId === sjedalo.igracId) as reakcija (reakcija.id)}
                <span class="reakcija-oblak" role="status">
                  <span aria-hidden="true">{REAKCIJE_EMOJI_PROSIRENE[reakcija.poruka]}</span>
                  {REAKCIJE_TEKST_PROSIRENE[reakcija.poruka]}
                </span>
              {/each}
            </div>
          {/if}
        {:else}
          <button
            type="button"
            class="tudje-sjedalo"
            aria-label={`Opcije za ${prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak)}`}
            aria-haspopup="menu"
            aria-expanded={izbornikPrijaveIgracaId === sjedalo.igracId}
            onclick={(event) => otvoriIzbornikPrijaveIgraca(sjedalo.igracId, event)}
          >
            <span class="avatar-s-bubbleom">
              {#if potvrdenMobilni !== true && zadnjiPotezIgraca(sjedalo.igracId)}
                {#key zadnjiPotezIgraca(sjedalo.igracId)!.rijec}
                  <span
                    class="rijec-oblak"
                    use:prilagodiOblak
                  >{@render trenutnaRijec(zadnjiPotezIgraca(sjedalo.igracId)!.rijec!)}</span>
                {/key}
              {/if}
              <span class="avatar-omot" class:avatar-nemiran={aktivno && avatarJeNemiran}>
                {#key odskociAvatara[sjedalo.igracId] ?? 0}
                  <span class="avatar-animacija"><Avatar avatarId={sjedalo.avatarId} avatarConfig={sjedalo.avatarConfig} avatarSlikaHash={sjedalo.avatarSlikaHash} rang={sjedalo.rang} gost={sjedalo.jeGost} velicina={72} vanjskaSlika={slikaSjedala(sjedalo.igracId, sjedalo.nadimak, false)} /></span>
                {/key}
                {#if aktivno && stanje.istekPotezaIso && !gameplayZavrsen}
                  <TimerPrsten istekIso={stanje.istekPotezaIso} serverVrijemeIso={stanje.serverVrijemeIso} trajanjeSek={stanje.trajanjePotezaSek ?? 30} velicina={84} partijaId={stanje.partijaId ?? ''} turnToken={stanje.turnToken} lokalniNaPotezu={lokalniNaPotezuZaPredIstek} {promijeniNemirAvatara} />
                {/if}
              </span>
            </span>
            <span class="ime-igraca" class:aktivno={aktivno} title={prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak)}>
              <span class="redak-imena">{#if sjedalo.jeBot}<span class="nadimak"><NadimakBota nadimak={sjedalo.nadimak} /></span>{:else}<span class="nadimak">{sjedalo.nadimak}</span>{/if}</span>
              {#if statusSjedala(sjedalo)}
                  <span class="rang-razina">{statusSjedala(sjedalo)}</span>
                {/if}
            </span>
          </button>
          {#if izbornikPrijaveIgracaId === sjedalo.igracId}
            <div class="izbornik-prijave-igraca" role="menu" aria-label="Prijava igrača">
              <button
                type="button"
                role="menuitem"
                disabled={prijavljeniIgraci.has(sjedalo.igracId) || prijavaIgracaUTijeku.has(sjedalo.igracId)}
                onclick={() => void prijaviIgraca(sjedalo.igracId)}
              >
                {#if prijavljeniIgraci.has(sjedalo.igracId)}Prijavljeno{:else if prijavaIgracaUTijeku.has(sjedalo.igracId)}Šaljem...{:else}Prijavi (pogrdan nadimak){/if}
              </button>
            </div>
          {/if}
          {#if !potiskivanjeProlaznih}
            <div class="reakcije-overlay" aria-live="polite">
              {#each reakcije.filter((reakcija) => reakcija.igracId === sjedalo.igracId) as reakcija (reakcija.id)}
                <span class="reakcija-oblak" role="status">
                  <span aria-hidden="true">{REAKCIJE_EMOJI_PROSIRENE[reakcija.poruka]}</span>
                  {REAKCIJE_TEKST_PROSIRENE[reakcija.poruka]}
                </span>
              {/each}
            </div>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
  {/if}
  {#if potvrdenMobilni === true}
    <div
      class="mobilna-rijec-zona"
      class:mobilna-rijec-zona--uvod={uvodNaMjestuRijeci}
      data-testid="mobilna-rijec-zona"
    >
      {#if uvodNaMjestuRijeci}
        <PocetnoOdbrojavanje
          rokIso={jePocetnoOdbrojavanje ? rokPocetnogOdbrojavanja : null}
          partijaId={stanje.partijaId ?? ''}
          tekstNajave={tekstNajaveNaPocetku}
          kompaktno={true}
          bind:cekanjeEl={pocetnoCekanjeEl}
        />
      {:else}
        <MobilnaTrenutnaRijec
          rijec={prikazanaRijec?.rijec ?? stanje.zadnjaRijec ?? null}
          trazenaSlova={stanje.trazenaSlova}
        />
      {/if}
      {#if prikaziFirstTimeHint}
        <p class="first-time-hint" role="status" data-testid="first-time-hint">{tekstHintaPrveBrzeIgre}</p>
      {/if}
    </div>
  {/if}
  {#if (jeTrening || jeTutorial) && stanje.treningNeaktivnost?.upozorenje && !gameplayZavrsen}
    <section class="trening-neaktivnost" role="status" aria-live="polite">
      <p>{jeTutorial ? 'Tutorial će se zatvoriti nakon pet minuta neaktivnosti.' : 'Trening će se zatvoriti nakon pet minuta neaktivnosti.'}</p>
      <button type="button" onclick={nastaviTrening}>{jeTutorial ? 'Nastavi tutorial' : 'Nastavi trening'}</button>
    </section>
  {/if}

  <section class="bijela-zona-igre">
    {#if stanje.ponistenaPoruka}
      <p class="obavijest-igre" role="alert">{stanje.ponistenaPoruka} <a href="/">Povratak</a></p>
    {/if}
    {#if prikaziZavrsniSazetak && potvrdenMobilni !== true && !jeTutorial}
      {@render zavrsniSazetakBlok()}
    {:else}
      {#if smijePrikazatiSpremanje({
        imaKraj: Boolean(stanje.kraj),
        zavrsniPrijelaz: stanje.zavrsniPrijelaz,
        partijaZavrsava: stanje.partijaZavrsava,
        statusSpremanja: stanje.statusSpremanja,
      })}
        <div class="zavrsni-sazetak" aria-live="polite">
          {#if stanje.eliminacije.at(-1)}
            <p class="sustav-bira-obrazlozenje">{sazetakEliminacije(stanje.eliminacije.at(-1)!)}</p>
          {/if}
          <p class="odbrojavanje-najava">Spremanje rezultata…</p>
        </div>
      {:else if jePocetniPrijelaz && potvrdenMobilni !== true}
        <PocetnoOdbrojavanje
          rokIso={jePocetnoOdbrojavanje ? rokPocetnogOdbrojavanja : null}
          partijaId={stanje.partijaId ?? ''}
          tekstNajave={tekstNajaveNaPocetku}
          bind:cekanjeEl={pocetnoCekanjeEl}
        />
      {:else if stanje.sustavBiraRijec && !gameplayZavrsen && potvrdenMobilni !== true}
        {@render sustavBiraBlok()}
      {:else if fazaDokaza && dokaz && !gameplayZavrsen && (potvrdenMobilni !== true || jaDokazujem)}
        <div class="dokaz-zona" aria-live="polite" data-testid="dokaz-zona">
          {#if jaDokazujem}
            <p class="dokaz-naslov">
              Dokaži nastavak na svoju riječ ‘{dokaz.izvornaRijec}’. Traži se ‘{dokaz.trazenaSlova}’.
            </p>
          {:else if cekamDokaz}
            <p class="dokaz-naslov">
              {imeIgraca(dokaz.autorId)} dokazuje nastavak na svoju riječ.
            </p>
          {:else}
            <p class="dokaz-naslov">
              {imeIgraca(dokaz.autorId)} dokazuje nastavak na ‘{dokaz.izvornaRijec}’. Traži se ‘{dokaz.trazenaSlova}’.
            </p>
          {/if}
        </div>
      {:else if !gameplayZavrsen}
        <div class="desktop-trazena">
          {@render karticaTrazenaSlovaDesktop()}
        </div>
      {/if}
      {#if prikaziFirstTimeHint && potvrdenMobilni !== true}
        <p class="first-time-hint" role="status" data-testid="first-time-hint">{tekstHintaPrveBrzeIgre}</p>
      {/if}

      {#if potvrdenMobilni !== true && !gameplayZavrsen && !stanje.sustavBiraRijec && jeEliminiran && !osobniRazlogMrtvihSlova}
        <p class="unos-status-ispao" role="status">Ispao si</p>
      {/if}
      {#if potvrdenMobilni !== true}
        {@render osobniRazlogBlok()}
      {/if}

      {#if prikaziUnosPoteza && potvrdenMobilni !== true}
        <form
          class="zona-poteza"
          class:zona-poteza-neaktivna={!jeNaPotezu || Boolean(tutorialZadrzanaRijec)}
          class:zona-poteza-samo-desktop={!jeNaPotezu && !tutorialZadrzanaRijec}
          class:zona-poteza-ceka-red={!jeNaPotezu && !tutorialZadrzanaRijec}
          use:pratiMobilniUnos
          onsubmit={(e) => { e.preventDefault(); if (jeNaPotezu) posaljiPotez(); }}
          aria-disabled={!jeNaPotezu}
        >
          <div
            class="mobilni-zaglavlje"
            class:mobilni-zaglavlje--timer={Boolean(
              stanje.istekPotezaIso && stanje.trajanjePotezaSek && stanje.trajanjePotezaSek > 0,
            )}
          >
            {#if stanje.istekPotezaIso && stanje.trajanjePotezaSek && stanje.trajanjePotezaSek > 0}
              <div class="mobilni-timer-crta">
                <TimerCrta
                  raspored="zaglavlje"
                  istekIso={stanje.istekPotezaIso}
                  serverVrijemeIso={stanje.serverVrijemeIso}
                  trajanjeSek={stanje.trajanjePotezaSek}
                  partijaId={stanje.partijaId ?? ''}
                  turnToken={stanje.turnToken}
                  lokalniNaPotezu={lokalniNaPotezuZaPredIstek}
                />
              </div>
            {/if}
            <p class="mobilni-tvoj-red" aria-live="polite">{tekstMobilnogOverlayReda(aktivnaFazaGameplaya)}</p>
          </div>
          <div class="mobilni-kontekst">
            {#if jaDokazujem && dokaz}
              <p class="mobilni-poseban-uvjet">Dokaži nastavak na ‘{dokaz.izvornaRijec}’.</p>
            {:else if cekamDokaz && dokaz}
              <p class="mobilni-poseban-uvjet">{imeIgraca(dokaz.autorId)} dokazuje nastavak.</p>
            {/if}
            {#if prikazanaRijec?.rijec}
              {@const duljinaTrenutne = Array.from(prikazanaRijec.rijec).length}
              <span
                class="mobilna-trenutna-rijec"
                class:duga={duljinaTrenutne > 10}
                class:vrlo-duga={duljinaTrenutne > 14}
              >{@render trenutnaRijec(prikazanaRijec.rijec)}</span>
            {/if}
          </div>
          <div class="mobilni-unos-blok">
            <div class="poruka-poteza-slot" aria-live="polite">
              {#if jeNaPotezu && imaPorukuPoteza}
                {@render porukaOdbijenogPoteza()}
              {/if}
            </div>
            {#if greskaNePostojiNaGumbu && odbijenaNepostojecaRijec}
              <span id="greska-rijec-ne-postoji" class="sr-only" role="alert">
                {odbijenaNepostojecaRijec} ne postoji u našem rječniku
              </span>
            {:else if greskaIskoristenaNaGumbu}
              <span id="greska-rijec-iskoristena" class="sr-only" role="alert">
                Riječ već bila.
              </span>
            {/if}
            <div class="desktop-unos-omot">
              <div class="unos-rijeci" class:unos-ima-gresku={unosImaGresku}>
                {#if tutorialZadrzanaRijec}
                  <!-- Cijela odigrana riječ ostaje u polju dok traje popup ispadanja. -->
                {:else if jeNaPotezu}
                  <span class="prefiks-unosa" aria-hidden="true">{prefiksRijeci}</span>
                {:else}
                  <span class="desktop-cekanje-reda">
                    <CekanjeReda
                      tekst={tekstCekanjaDesktop}
                      prikaziTocke={tekstCekanjaDesktop !== TEKST_BOT_RAZMISLJA}
                    />
                  </span>
                {/if}
                <input
                  bind:this={unosInput}
                  type="text"
                  value={tutorialZadrzanaRijec ?? (jeNaPotezu ? unosNastavkaRijeci : '')}
                  onfocus={() => {
                    if (!jeNaPotezu || gameplayZavrsen) {
                      unosInput?.blur();
                      return;
                    }
                    korisnikJeFokusiraoUnos = true;
                    // #222 C03: tipkovnica nije history state.
                  }}
                  onblur={(event) => {
                    // #161: tijekom validacije ne dopusti gubitak fokusa (iOS spušta tipkovnicu).
                    // #222 C03: ova grana je desktop/legacy forma (MobilniUnos je odvojen).
                    if (jeNaPotezu && slanjeUTijeku && !gameplayZavrsen) {
                      queueMicrotask(() => {
                        if (jeNaPotezu && !gameplayZavrsen && !autofokusPoteza.namjernoZatvoren()) {
                          unosInput?.focus({ preventScroll: true });
                        }
                      });
                      return;
                    }
                    const tehnicki = jeTehnickiGubitakFokusa({
                      zatvaramBezPovijesti: false,
                      dijalogOtvoren: neZnamDijalog || napustiDijalog,
                      input: unosInput,
                      relatedTarget: event.relatedTarget,
                    });
                    // Namjerno zatvaranje tipkovnice — ne auto-recovery na istom potezu.
                    if (jeNaPotezu && !gameplayZavrsen && !tehnicki) {
                      autofokusPoteza.obiljeziNamjerniBlur();
                      zabiljeziMobilniFokus('namjerni_blur', {
                        partijaId: stanje.partijaId ?? undefined,
                        turnToken: stanje.turnToken,
                        namjernoZatvoren: true,
                      });
                    }
                  }}
                  oninput={(event) => { if (!(event instanceof InputEvent) || !event.isComposing) normalizirajUnos(event.currentTarget); }}
                  oncompositionend={(event) => normalizirajUnos(event.currentTarget)}
                  autocomplete="off"
                  autocapitalize="characters"
                  autocorrect="off"
                  spellcheck={false}
                  inputmode="text"
                  enterkeyhint="send"
                  maxlength={tutorialZadrzanaRijec ? 31 : najviseZnakovaNastavka}
                  aria-label={tutorialZadrzanaRijec
                    ? `Odigrana riječ ${tutorialZadrzanaRijec}`
                    : !jeNaPotezu
                    ? tekstCekanjaDesktop
                    : jaDokazujem
                      ? `Dokaži nastavak na ${prefiksRijeci.toUpperCase()}`
                      : `Dovrši riječ na ${prefiksRijeci.toUpperCase()}`}
                  aria-invalid={unosImaGresku}
                  aria-describedby={greskaNePostojiNaGumbu && odbijenaNepostojecaRijec
                    ? 'greska-rijec-ne-postoji'
                    : greskaIskoristenaNaGumbu && iskoristenaRijec
                      ? 'greska-rijec-iskoristena'
                      : undefined}
                  aria-busy={jeNaPotezu && slanjeUTijeku}
                  disabled={!jeNaPotezu || !vezaSpremna || Boolean(tutorialZadrzanaRijec)}
                />
              </div>
            </div>
            {#if jeNaPotezu}
              <div class="potez-gumbi">
                {#if jaDokazujem || (!stanje.jePrivatna || stanje.trajanjePotezaSek === 0 || !stanje.istekPotezaIso || stanje.istekPotezaIso === '')}
                  <button
                    type="button"
                    class="ne-znam-gumb ne-znam-gumb--ikona"
                    disabled={!jeNaPotezu || slanjeUTijeku || !vezaSpremna || posaljiOdbijen || Boolean(tutorialZadrzanaRijec)}
                    onclick={posaljiNeZnam}
                    aria-label="Ne znam"
                  >
                    <img
                      class="potez-gumb-ikona"
                      src="/ikone/predaja-x.webp"
                      alt=""
                      width="48"
                      height="48"
                      draggable="false"
                    />
                  </button>
                {/if}
                <button
                  type="submit"
                  class="posalji-gumb"
                  class:posalji-gumb--ikona={posaljiTekstStanja === null}
                  class:posalji-odbijen={posaljiOdbijen && jeNaPotezu}
                  class:posalji-rijec-ne-postoji={greskaRijeciNaGumbu && jeNaPotezu && !posaljiOdbijen}
                  disabled={!jeNaPotezu || slanjeUTijeku || !vezaSpremna || posaljiOdbijen || greskaRijecNePostoji || greskaRijecIskoristena || Boolean(tutorialZadrzanaRijec)}
                  onmousedown={(e) => e.preventDefault()}
                  aria-label={!jeNaPotezu
                    ? `Pošalji (nije tvoj red), niz bez greške: ${stanje.trenutniStreak}`
                    : posaljiOdbijen
                      ? 'Odbijeno'
                      : greskaNePostojiNaGumbu
                        ? 'Riječ ne postoji'
                        : greskaIskoristenaNaGumbu
                          ? 'Riječ već bila'
                          : `Pošalji, niz bez greške: ${stanje.trenutniStreak}`}
                >
                  <span
                    class="posalji-sadrzaj"
                    class:posalji-sadrzaj--skriven={posaljiTekstStanja !== null}
                    aria-hidden="true"
                  >
                    <IkonaPosalji varijanta="desktop" nizBezGreske={stanje.trenutniStreak} />
                  </span>
                  {#if posaljiTekstStanja !== null}
                    <span class="posalji-status" in:fade={{ duration: 120 }} out:fade={{ duration: 120 }}>{posaljiTekstStanja}</span>
                  {/if}
                </button>
              </div>
            {/if}
          </div>
        </form>
        {#if partijaId}
          {#if PanelPrijavaRijeciKomponenta && partijaId && !jeTutorial}
            <div class="prijava-rijeci-igra">
              <PanelPrijavaRijeciKomponenta
                {partijaId}
                potezi={lokalniPoteziZaPrijavu}
                {odbijeneRijeci}
                bind:prijavljeneOdbijene={prijavljeneOdbijeneRijeci}
                {prijavaOdbijeneUTijeku}
                bind:brojDodavanje={brojPrijavaDodavanje}
                bind:limitDodavanjeDosegnut
                onPrijaviOdbijenu={(rijec: string) => prijaviOdbijenuRijec(rijec, true)}
                sakrijZahvaluToast={!gameplayZavrsen}
                ucitavanje={ucitavanjePotezaPrijava}
                greska={greskaPotezaPrijava}
                imaJos={imaJosPotezaPrijava}
                naUcitajJos={() => void ucitajPotezeZaPrijavu(true)}
                naOtvori={() => void ucitajPotezeZaPrijavu(false)}
                otvorenoPocetno={false}
              />
            </div>
          {/if}
        {/if}
      {/if}
    {/if}
    {#if potvrdenMobilni !== true}
      {@render softFeedbackMrtvihSlovaBlok()}
    {/if}
    {#if cekamDokaz && !stanje.ponistenaPoruka}
      <aside class="promatranje-traka dokaz-cekam" aria-live="polite" data-testid="dokaz-cekam">
        <p>Čekaš dokaz. Još nisi ispao.</p>
      </aside>
    {:else if smijePrikazatiPromatraca({
      jeEliminiran,
      imaKraj: Boolean(stanje.kraj),
      partijaZavrsava: stanje.partijaZavrsava,
      zavrsniPrijelaz: stanje.zavrsniPrijelaz,
      statusSpremanja: stanje.statusSpremanja,
      ponistena: Boolean(stanje.ponistenaPoruka),
    }) && potvrdenMobilni !== true}
      <aside class="promatranje-traka" aria-live="polite">
        {@render promatracPoruka()}
      </aside>
    {/if}
  </section>
  </div>
  {#if potvrdenMobilni === true}
    {#if (jeNaPotezu || jaDokazujem) && !jeEliminiran && !gameplayZavrsen}
      <button
        type="button"
        class="napusti-igru"
        aria-label="Ne znam"
        disabled={mobilniXOnemogucen}
        onpointerdown={naPointerDownMobilnogXa}
        onpointerup={naPointerUpMobilnogXa}
        onpointercancel={naPrekidMobilnogXa}
        onclick={naAktivacijuMobilnogXa}
      >
        <img src="/ikone/predaja-x.webp" alt="" draggable="false" />
      </button>
    {/if}
    <DijagnostikaViewportOverlay />
    <div
      class="mobilni-unos-host"
      class:mobilni-promatrac={prikaziMobilnogPromatraca}
      class:mobilni-dock-rezerva={jeEliminiran}
      data-testid={jeEliminiran ? 'mobilni-dock-rezerva' : 'mobilni-unos'}
      onpointerdowncapture={naPointerDownMobilnogHosta}
      style:height={jeEliminiran ? `${visinaMobilnogDocka || 264}px` : undefined}
      use:pratiVisinuDocka
    >
      {#if !jeEliminiran}
      <MobilniUnos
        bind:inputEl={unosInput}
        nastavak={tutorialZadrzanaRijec ?? unosNastavkaRijeci}
        prefiks={tutorialZadrzanaRijec ? '' : prefiksRijeci}
        maxlength={tutorialZadrzanaRijec ? 31 : najviseZnakovaNastavka}
        ariaLabel={mobilniAriaLabela}
        status={tutorialZadrzanaRijec ? 'neaktivan' : mobilniSklop.status}
        siv={tutorialZadrzanaRijec ? true : mobilniSklop.siv}
        niski={false}
        mozeUrediti={tutorialZadrzanaRijec ? false : mobilniSklop.uredjivanje}
        mozePoslati={tutorialZadrzanaRijec ? false : mobilniSklop.slanje}
        zakljucanaRijec={tutorialZadrzanaRijec}
        {slanjeUTijeku}
        ariaInvalid={unosImaGresku}
        potres={unosImaGresku ? brojGreskeUnosa : 0}
        ariaDescribedBy={mobilnaGreska ? 'mobilna-greska-poteza-tekst' : undefined}
        partijaId={stanje.partijaId}
        turnToken={stanje.turnToken}
        nizBezGreske={stanje.trenutniStreak}
        skrivena={odlukaMobilnogDocka === 'info'}
        tekstCekanja={tekstCekanjaMobilni}
        onNastavak={(v) => {
          postaviNastavakRijeci(v);
        }}
        onPosalji={() => posaljiPotez()}
        onFokus={naFokusMobilnogUnosa}
        onGubitakFokusa={naGubitakFokusaMobilnogUnosa}
      />
      {:else if odlukaMobilnogDocka !== 'info'}
        <div class="mobilni-dock-stog">
          {@render mobilniDockStog(mobilniOdUnosa)}
          {#if prikaziMobilnogPromatraca && !mobilnaProlaznaObavijest}
            <aside class="promatranje-traka" aria-live="polite" data-testid="mobilni-promatrac">
              {@render promatracPoruka()}
            </aside>
          {/if}
        </div>
      {/if}
      {#if odlukaMobilnogDocka === 'info'}
        <div
          class="mobilni-dock-info"
          class:mobilni-dock-info--od-unosa={jeJavna || mobilniOdUnosa}
          data-testid="mobilni-dock-info"
        >
          {@render mobilniDockStog(jeJavna || mobilniOdUnosa)}
          {#if !mobilnaVezaSpremnaUi}
            <p class="mobilni-dock-veza">Povezivanje…</p>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
  </div>
  </div>

{:else}
  <!-- nepoznato: ne renderiraj stol druge partije niti njezine interakcije -->
  <div class="zavrsni-header"><Header /></div>
  <section class="partija-zavrsena-info" data-testid="partija-rute-nepoznato" aria-live="polite">
    <h1 class="page-title">Učitavanje igre…</h1>
    <p>Pripremamo stol. Ako se ništa ne dogodi, vrati se na naslovnu.</p>
    <a href="/" class="igraj-opet-gumb">Povratak na naslovnu</a>
  </section>
{/if}

{#if tutorialPredajaBlokada}
  <div
    class="dijalog-overlay"
    role="presentation"
    onkeydown={(e) => {
      if (e.key === 'Escape') tutorialPredajaBlokada = false;
    }}
    onclick={() => (tutorialPredajaBlokada = false)}
  >
    <div
      class="dijalog potvrda-ne-znam"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-predaja-blokada-naslov"
      tabindex="-1"
      data-testid="tutorial-predaja-blokada"
      onclick={(e) => e.stopPropagation()}
    >
      <h3 id="tutorial-predaja-blokada-naslov">{PORUKE.tutorialPredajaPrviPotez}</h3>
      <ul class="tutorial-prijedlozi">
        {#each TUTORIAL_PRVI_POTEZ_PRIJEDLOZI as rijec (rijec)}
          <li>{rijec}</li>
        {/each}
      </ul>
      <div class="dijalog-gumbi">
        <button type="button" class="potvrdi-dijalog-gumb" onclick={() => (tutorialPredajaBlokada = false)}>
          {PORUKE.tutorialRazumijem}
        </button>
      </div>
    </div>
  </div>
{/if}

{#if neZnamDijalog}
  <div
    class="dijalog-overlay"
    role="presentation"
    bind:this={dijalogOverlayEl}
    onkeydown={(e) => {
      if (e.key === 'Escape') neZnamDijalog = false;
    }}
    onclick={() => {
      if (performance.now() < dijalogIgnoriraKlikDo) return;
      neZnamDijalog = false;
    }}
  >
    <div
      class="dijalog potvrda-ne-znam"
      role="dialog"
      aria-modal="true"
      aria-labelledby="potvrda-ne-znam-naslov"
      tabindex="-1"
      use:mobilniDijalogTrap={{
        onEscape: () => (neZnamDijalog = false),
        aktivan: potvrdenMobilni === true,
      }}
      onclick={(e) => e.stopPropagation()}
    >
      <h3 id="potvrda-ne-znam-naslov">Predati potez?</h3>
      <div class="dijalog-gumbi">
        <button type="button" class="potvrdi-dijalog-gumb" onclick={potvrdiNeZnam}>Da</button>
        <button type="button" class="sporedni-dijalog-gumb" onclick={() => (neZnamDijalog = false)}>Ne</button>
      </div>
    </div>
  </div>
{/if}

{#if napustiDijalog}
  <div
    class="dijalog-overlay"
    role="presentation"
    bind:this={dijalogOverlayEl}
    onkeydown={(e) => {
      if (e.key === 'Escape') odustaniOdNapustanja();
    }}
    onclick={odustaniOdNapustanja}
  >
    <div
      class="dijalog potvrda-napusti"
      role="dialog"
      aria-modal="true"
      aria-labelledby="potvrda-napusti-naslov"
      tabindex="-1"
      use:mobilniDijalogTrap={{
        onEscape: odustaniOdNapustanja,
        aktivan: potvrdenMobilni === true,
      }}
      onclick={(e) => e.stopPropagation()}
    >
      <h3 id="potvrda-napusti-naslov">Napusti igru</h3>
      <p class="dijalog-opis">Ako izađeš, predao si potez.</p>
      <div class="dijalog-gumbi">
        <button type="button" class="potvrdi-dijalog-gumb" onclick={potvrdiNapustanje}>Da</button>
        <button type="button" class="sporedni-dijalog-gumb" onclick={odustaniOdNapustanja}>Ne</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .zavrsni-header {
    width: 100vw;
    margin-left: calc(50% - 50vw);
  }

  .zavrsni-header + h2 {
    margin-top: 24px;
  }

  .toast-nagrade-poteza {
    position: fixed;
    top: max(12px, env(safe-area-inset-top, 0px));
    left: 50%;
    transform: translateX(calc(-50% + var(--toast-swipe-x, 0px)));
    z-index: 1050;
    /* Kartica hvata swipe/križić; pointerdown preventDefault čuva fokus unosa. */
    pointer-events: auto;
    touch-action: pan-y;
    width: min(520px, calc(100vw - 24px));
    padding: 10px 44px 10px 14px;
    overflow: visible;
    border-radius: 10px;
    background: var(--boja-povrsina);
    color: var(--boja-isticanje-tekst);
    box-shadow: var(--sjena-suptilna);
    text-align: center;
    animation: ulaz-toasta-nagrade 320ms cubic-bezier(.2, .8, .2, 1);
  }
  .toast-nagrade-poteza p {
    margin: 0;
  }
  .toast-nagrade-poteza p + p {
    margin-top: 4px;
  }
  .toast-nagrade-zatvori {
    position: absolute;
    top: 4px;
    right: 4px;
    display: grid;
    width: 44px;
    height: 44px;
    place-items: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
  }
  .toast-nagrade-kaladont,
  .toast-nagrade-kolekcija,
  .toast-nagrade-eliminacija,
  .toast-nagrade-pobjeda {
    color: var(--boja-isticanje-tekst);
    font-size: var(--tekst-baza);
    font-weight: 700;
  }
  .toast-nagrade-kategorija,
  .toast-nagrade-potez {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
    font-weight: 600;
  }
  .toast-nagrade-poteza:not(:has(.toast-nagrade-kaladont)):not(:has(.toast-nagrade-kolekcija)) .toast-nagrade-kategorija,
  .toast-nagrade-poteza:not(:has(.toast-nagrade-kaladont)):not(:has(.toast-nagrade-kolekcija)):not(:has(.toast-nagrade-kategorija)) .toast-nagrade-potez {
    color: var(--boja-isticanje-tekst);
    font-size: var(--tekst-baza);
    font-weight: 700;
  }
  .toast-nagrade-poteza:has(.toast-nagrade-kaladont) .toast-nagrade-kolekcija {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
    font-weight: 600;
  }
  @keyframes ulaz-toasta-nagrade {
    0% { opacity: 0; transform: translateX(-50%) translateY(-16px); }
    100% { opacity: 1; transform: translateX(-50%) translateY(0); }
  }
  @keyframes ulaz-toasta-nagrade-dolje {
    0% { opacity: 0; transform: translateX(-50%) translateY(16px); }
    100% { opacity: 1; transform: translateX(-50%) translateY(0); }
  }
  @media (prefers-reduced-motion: reduce) {
    .toast-nagrade-poteza { animation: none; }
  }
  @media (max-width: 999px) {
    /* #206: mobilni toast na dnu, desktop ostaje gore. */
    .toast-nagrade-poteza {
      top: auto;
      bottom: max(12px, env(safe-area-inset-bottom, 0px));
      animation-name: ulaz-toasta-nagrade-dolje;
    }
    /* Eliminacija i pobjeda ostaju gore, u ravnini s vrhom, bez diranja docka. */
    .toast-nagrade-poteza.toast-nagrade-poteza--vrh {
      top: env(safe-area-inset-top, 0px);
      bottom: auto;
      width: 100%;
      max-width: 100%;
      border-radius: 0 0 10px 10px;
      animation-name: ulaz-toasta-nagrade;
    }
    /* Mora pobijediti .mobilni-potez { display: flex } inače overlay ostaje kad nije red. */
    .zona-poteza.zona-poteza-samo-desktop,
    .zona-poteza.zona-poteza-samo-desktop:global(.mobilni-potez) {
      display: none !important;
    }
  }
  .sr-samo {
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
  .rang-razina { display: block; margin-top: 2px; color: var(--boja-tekst-sekundarni); font-size: 16px; line-height: 1.25; font-weight: 600; white-space: normal; }

  .zavrsni-sazetak {
    padding: 8px 0 4px;
    text-align: center;
  }
  .pobjednik-sazetak {
    margin: 8px 0;
    color: var(--boja-isticanje-slova);
    font-family: var(--font-naslov);
    font-size: clamp(1.45rem, 4.2vw, 2rem);
    font-weight: 800;
    line-height: 1.15;
  }
  .izazov-uvjet-pogreske {
    max-width: 36rem;
    margin: 0 auto 8px;
    color: var(--boja-tekst-osnovni);
    font-size: var(--tekst-baza);
    font-weight: 700;
    line-height: 1.35;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .odbrojavanje-najava {
    margin: 8px 0 0;
    color: var(--boja-tekst-sekundarni);
    font-size: inherit;
  }
  .odbrojavanje-najava strong {
    color: var(--boja-akcent-tekst);
  }
  .zavrsni-dnk,
  .zavrsna-dostignuca,
  .pohvale-igre {
    max-width: none;
    margin: 24px auto 0;
    padding: 18px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina);
    text-align: left;
  }
  .pohvale-igre h3 {
    margin: 0 0 12px;
  }
  .pohvale-igre-lista {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 10px;
  }
  .pohvale-igre-lista li {
    display: grid;
    gap: 4px;
  }
  .pohvale-igre-dijeljeno {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni, 0.9rem);
  }
  .ocjena-igre-zavrsna {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 12px;
    max-width: none;
    margin: 24px auto 0;
    padding: 0;
    color: var(--boja-tekst-sekundarni);
    text-align: left;
  }
  .ocjena-igre-zavrsna strong { color: var(--boja-tekst-naslov); font-size: 1.05rem; }
  .ocjena-igre-zavrsna a { color: var(--boja-isticanje-tekst); font-size: var(--tekst-sitni); font-weight: 700; }
  .ocjena-zvjezdice {
    display: inline-flex;
    align-items: center;
    gap: 0.08em;
    line-height: 1;
  }
  .ocjena-zvjezdice img { width: 1.45rem; height: 1.45rem; object-fit: contain; }
  .zavrsni-dnk-zaglavlje {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .zavrsni-dnk-natpis {
    margin: 0 0 2px;
    color: var(--boja-akcent-tekst);
    font-size: var(--tekst-mikro);
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .zavrsna-dostignuca h3 {
    margin: 0;
    color: var(--boja-tekst-naslov);
    font-family: var(--font-naslov);
    font-size: 1.35rem;
  }
  .osobni-rezultati-naslov {
    max-width: none;
    margin: 24px auto 0;
    color: var(--boja-tekst-naslov);
    font-family: var(--font-naslov);
    font-size: 1.35rem;
    text-align: left;
  }
  .zavrsni-dnk-zaglavlje > strong {
    color: var(--boja-akcent-tekst);
    font-size: 1.35rem;
    white-space: nowrap;
  }
  .dnk-otkljucan-poruka,
  .dnk-napredak-poruka {
    margin: 14px 0 10px;
    color: var(--boja-tekst-sekundarni);
  }
  .dnk-otkljucan-poruka strong {
    color: var(--boja-tekst-osnovni);
  }
  .dnk-napredak-traka {
    height: 10px;
    overflow: hidden;
    border-radius: var(--radijus-pill);
    background: var(--boja-obrub);
  }
  .dnk-napredak-traka span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--boja-isticanje-slova);
  }
  .zavrsni-niz {
    width: 100%;
    margin: 24px 0 0;
    padding: 16px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina-2);
  }
  .zavrsni-niz h3 { margin: 0 0 6px; }
  .zavrsni-niz p { margin: 4px 0; color: var(--boja-tekst-sekundarni); }
  .zavrsni-niz strong { color: var(--boja-isticanje-tekst); }
  .zavrsni-niz .trenutna-forma { font-size: 1.15rem; }
  .zavrsna-mini-povijest { display: grid; gap: 8px; margin-top: 14px; }
  .zavrsni-rezultati { display: flex; flex-wrap: wrap; gap: 6px; }
  .zavrsni-rezultati span { display: grid; width: 28px; height: 28px; place-items: center; border: 2px solid transparent; border-radius: 50%; font-weight: 800; }
  .zavrsni-rezultati .pobjeda { background: var(--boja-uspjeh-pozadina); color: var(--boja-uspjeh-tekst); }
  .zavrsni-rezultati .poraz { background: var(--boja-poraz-pozadina); color: var(--boja-poraz-tekst); }
  .zavrsna-kolekcija {
    width: 100%;
    max-width: none;
    margin: 24px 0 0;
    padding: 18px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina-2);
  }
  .zavrsna-kolekcija h3,
  .zavrsna-kolekcija h4 {
    margin: 0 0 12px;
  }
  .zavrsna-kolekcija-napredak {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
  }
  .zavrsna-kolekcija-napredak div {
    display: grid;
    gap: 4px;
  }
  .zavrsna-kolekcija-napredak span,
  .zavrsna-kolekcija-sljedeca {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }
  .zavrsna-kolekcija-napredak strong {
    color: var(--boja-isticanje-tekst);
    font-size: 1.2rem;
  }
  .zavrsna-kolekcija-sljedeca {
    margin: 14px 0 0;
  }
  .zavrsna-kolekcija-dodano {
    margin-top: 18px;
    padding-top: 16px;
    border-top: 1px solid var(--boja-obrub);
  }
  .zavrsna-kolekcija-kategorije {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .zavrsna-kolekcija-kategorije button {
    border: 0;
    padding: 7px 10px;
    border-radius: 6px;
    background: var(--boja-povrsina-3);
    color: var(--boja-isticanje-tekst);
    cursor: pointer;
    font: inherit;
    font-size: var(--tekst-sitni);
    font-weight: 700;
  }
  .zavrsna-kolekcija-kategorije button:hover,
  .zavrsna-kolekcija-kategorije button:focus-visible {
    background: var(--boja-obrub);
  }
  .kolekcija-modal-pozadina {
    position: fixed;
    z-index: 200;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 20px;
    background: var(--boja-zastor);
  }
  .kolekcija-modal {
    position: relative;
    width: min(520px, 100%);
    max-height: min(680px, calc(100vh - 40px));
    overflow: auto;
    padding: 24px;
    border: 0;
    border-radius: 10px;
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-modal);
  }
  .kolekcija-modal h3 {
    margin: 0;
    padding-right: 36px;
  }
  .kolekcija-modal p {
    margin: 6px 0 18px;
    color: var(--boja-tekst-sekundarni);
  }
  .kolekcija-modal-zatvori {
    position: absolute;
    top: 12px;
    right: 14px;
    border: 0;
    background: transparent;
    color: var(--boja-tekst-osnovni);
    font-size: 1.8rem;
    line-height: 1;
    cursor: pointer;
  }
  .kolekcija-modal-rijeci {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .kolekcija-modal-rijeci li {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    border-radius: 5px;
    background: var(--boja-povrsina-3);
  }
  .kolekcija-modal-lema {
    font-weight: 600;
  }
  .kolekcija-modal-oblik {
    font-size: 0.9rem;
    color: var(--boja-tekst-sekundarni);
  }
  .kolekcija-modal-oznake {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .kolekcija-oznaka {
    font-size: 0.85rem;
    line-height: 1.3;
    padding: 2px 6px;
    border: 1px solid var(--boja-obrub, currentColor);
    border-radius: 4px;
  }
  .zavrsna-dostignuca h3 {
    margin-bottom: 12px;
  }
  .zavrsna-dostignuca-mrezica {
    display: grid;
    gap: 10px;
  }
  .zavrsna-dostignuca,
  .ocjena-igre-zavrsna,
  .osobni-rezultati-naslov,
  .iskustvo-partije,
  .napredak-misija,
  .dnk-promjena {
    width: 100%;
    max-width: none;
  }
  :global(.iskustvo-partije),
  :global(.napredak-misija),
  :global(.dnk-promjena) {
    margin-top: 24px;
    margin-bottom: 0;
  }
  @media (max-width: 999px) {
    .zavrsni-dnk,
    .zavrsna-dostignuca,
    .pohvale-igre,
    .zavrsna-kolekcija { padding: 14px; }
    .zavrsni-dnk-zaglavlje { align-items: flex-start; flex-direction: column; }
    .zavrsna-kolekcija-napredak { grid-template-columns: 1fr; gap: 10px; }
  }
  .naPotezu {
    font-weight: bold;
    border-color: var(--boja-isticanje-slova);
    border-radius: 16px;
    background: var(--boja-povrsina-2);
    animation: sjedalo-na-potezu 420ms ease-out;
  }
  .eliminiran {
    border-color: transparent;
    border-radius: 16px;
    background: transparent;
    opacity: 1;
  }
  .eliminiran .avatar-omot {
    filter: grayscale(1);
    opacity: 0.55;
  }
  .eliminiran .ime-igraca,
  .eliminiran .nadimak,
  .eliminiran .rang-razina {
    color: var(--boja-tekst-sekundarni);
  }
  .igraci-red li.izbornik-otvoren {
    z-index: 20;
  }
  .igraci-red li.eliminiran.izbornik-otvoren {
    opacity: 1;
  }
  .igraci-red {
    position: static;
    list-style: none;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 8px;
    row-gap: 8px;
    margin: 0 -16px;
    padding: 8px 16px;
    background: var(--boja-pozadina-podloga);
    overflow-x: clip;
  }
  .aktivna-partija-sadrzaj {
    display: flex;
    flex-direction: column;
  }
  /*
   * Desktop: contents čuva flex/order raspored roditelja.
   * Napomena: CSS `>` selektori i dalje vide ovaj DOM čvor — trenutno nema
   * `.aktivna-partija-sadrzaj > …` pravila koja bi se polomila.
   */
  .mobilni-gameplay-host {
    display: contents;
  }
  .trening-neaktivnost {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border-block: 1px solid var(--boja-rub);
    background: var(--boja-povrsina);
    position: relative;
    z-index: 90;
  }
  .trening-neaktivnost p { margin: 0; }
  .trening-neaktivnost button {
    flex: 0 0 auto;
    min-height: 40px;
    padding: 8px 14px;
    border: 1px solid var(--boja-akcent);
    border-radius: 6px;
    color: var(--boja-tekst-naslov);
    background: var(--boja-povrsina-2);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  @media (max-width: 480px) {
    .trening-neaktivnost { align-items: stretch; flex-direction: column; }
  }
  .aktivna-partija-sadrzaj .bijela-zona-igre {
    order: 1;
  }
  .aktivna-partija-sadrzaj :global(.panel-prijava-rijeci) {
    order: 2;
  }
  .igraci-red li {
    position: relative;
    box-sizing: border-box;
    min-width: 0;
    width: 100%;
    height: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    padding: 6px 4px 8px;
    border: 4px solid transparent;
    font-size: var(--tekst-mali);
  }
  .red-label {
    flex: none;
    min-height: 40px;
    width: 100%;
    margin-bottom: 4px;
    color: transparent;
    font-size: 16px;
    text-align: center;
    white-space: normal;
    font-weight: 700;
    line-height: 1.25;
  }
  .red-label.vidljiv {
    color: var(--boja-isticanje-slova);
  }
  .red-label.lokalni-red {
    font-weight: 800;
    letter-spacing: 0.04em;
  }
  .red-label.ispao {
    color: var(--boja-tekst-sekundarni);
    font-weight: 600;
  }
  .ime-igraca.aktivno {
    color: var(--boja-isticanje-slova);
  }
  .oznaka-ti {
    flex: none;
    display: inline-block;
    padding: 2px 6px;
    border: 1px solid var(--boja-isticanje-slova);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-isticanje-slova);
    color: #1a1815;
    font-size: var(--tekst-mikro);
    font-weight: 700;
    line-height: 1;
    letter-spacing: 0.04em;
    text-decoration: none;
    vertical-align: middle;
  }
  .oznaka-statusa {
    margin-left: 6px;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
    font-weight: 600;
  }
  .oznaka-tezine-bota {
    flex: 0 0 auto;
    max-width: 9.5em;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 1px 6px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-osnovni);
    font-size: var(--tekst-mikro);
    font-weight: 700;
    letter-spacing: 0.01em;
  }
  .avatar-omot {
    margin-bottom: 0;
  }
  .avatar-s-bubbleom {
    position: relative;
    width: 100%;
    height: 84px;
    flex: none;
    
    margin-bottom: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: visible;
  }
  .reakcije-overlay {
    position: absolute;
    top: 124px;
    left: 50%;
    z-index: 1000;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: max-content;
    max-width: min(280px, calc(100vw - 24px));
    pointer-events: none;
    transform: translateX(-50%);
  }
  @keyframes sjedalo-na-potezu {
    0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--boja-isticanje-slova) 45%, transparent); }
    100% { box-shadow: 0 0 0 8px transparent; }
  }
  .igraci-red li.naPotezu .avatar-omot {
    border-radius: 50%;
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--boja-isticanje-slova) 30%, transparent);
  }
  .avatar-omot {
    position: relative;
    width: 84px;
    height: 84px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .avatar-animacija {
    display: inline-flex;
    animation: odskok-avatara 280ms ease-out;
  }
  .avatar-omot.avatar-nemiran .avatar-animacija {
    animation: nemir-avatara 360ms ease-in-out infinite;
  }
  @keyframes odskok-avatara {
    0% { transform: translateY(0); }
    45% { transform: translateY(-5px); }
    100% { transform: translateY(0); }
  }
  @keyframes nemir-avatara {
    0%, 100% { transform: translateX(0); }
    25% { transform: translateX(-1px); }
    75% { transform: translateX(1px); }
  }
  .nagrada-za-rijec {
    justify-content: center;
    border: 1px solid var(--boja-isticanje-slova);
    background: color-mix(in srgb, var(--boja-isticanje-slova) 22%, transparent);
    color: var(--boja-tekst-osnovni);
    text-align: center;
    font-weight: 700;
  }
  .nagrada-srednji {
    border-color: var(--boja-mint);
  }
  .nagrada-veliki {
    border-color: var(--boja-akcent);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--boja-akcent) 18%, transparent);
  }
  .nagrada-streak {
    display: block;
    margin-top: 2px;
    font-size: var(--tekst-mikro);
    font-weight: 600;
  }

  .nagrada-ukras {
    display: block;
    margin: 2px 0;
    font-size: 1.1em;
    letter-spacing: 0.08em;
  }

  .nagrada-napredak {
    display: block;
    margin-top: 4px;
    font-size: var(--tekst-mali);
    font-weight: 600;
  }

  .tudje-sjedalo {
    display: flex;
    width: 100%;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .tudje-sjedalo.bez-akcije,
  .vlastito-sjedalo.bez-akcije {
    cursor: default;
  }

  .tudje-sjedalo:focus-visible {
    outline: 2px solid var(--boja-cta-pozadina);
    outline-offset: 2px;
  }

  .izbornik-prijave-igraca {
    position: absolute;
    z-index: 5;
    top: calc(100% - 4px);
    left: 50%;
    display: grid;
    min-width: 180px;
    gap: 4px;
    padding: 8px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-modal);
    transform: translateX(-50%);
  }

  .izbornik-prijave-igraca button {
    padding: 8px 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-size: 0.9rem;
    text-align: left;
    cursor: pointer;
  }

  .izbornik-prijave-igraca button:hover:not(:disabled) {
    background: var(--boja-povrsina-2);
  }

  .izbornik-prijave-igraca button:disabled {
    opacity: 0.7;
    cursor: default;
  }

  .vlastito-sjedalo {
    display: flex;
    width: 100%;
    min-height: 0;
    flex-direction: column;
    align-items: center;
    gap: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .vlastito-sjedalo:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 4px;
  }
  .izbornik-brzih-poruka {
    position: absolute;
    z-index: 100;
    top: 124px;
    left: 50%;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--razmak-4);
    width: min(216px, calc(100vw - 24px));
    padding: var(--razmak-8);
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: 8px;
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-modal);
    transform: translateX(-50%);
    animation: otvaranje-izbornika-reakcija 160ms ease-out;
  }
  .izbornik-brzih-poruka button {
    min-width: 0;
    min-height: 44px;
    padding: 4px 6px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina-3);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-size: var(--tekst-sitni);
    cursor: pointer;
  }
  .izbornik-brzih-poruka button:hover,
  .izbornik-brzih-poruka button:focus-visible {
    border-color: var(--boja-isticanje-slova);
    background: var(--boja-povrsina-2);
  }
  @keyframes otvaranje-izbornika-reakcija {
    from { opacity: 0; transform: translateX(-50%) translateY(-4px) scale(0.96); }
    to { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
  }
  .ime-igraca {
    font-family: var(--font-tijelo);
    display: block;
    width: 100%;
    font-size: 18px;
    line-height: 1.2;
    text-align: center;
  }
  .redak-imena { display: flex; align-items: center; justify-content: center; gap: 6px; min-width: 0; }
  .nadimak { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .promatranje-traka { flex-direction: column; align-items: stretch; }
  .promatranje-akcije { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .promatranje-traka p { margin: 0; font-size: var(--tekst-baza); }
  .mobilni-trazena-iznad {
    display: none;
  }
  .desktop-trazena {
    display: block;
  }
  .first-time-hint {
    margin: 8px 0 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
    font-weight: 600;
    line-height: 1.35;
    text-align: center;
  }
  .rijec-kartica {
    min-height: 0;
    background: transparent;
    border-radius: 0;
    padding: 4px 0 0;
    box-shadow: none;
    text-align: center;
  }
  .stol-trazena {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 0;
    padding: 10px 0 6px;
    text-align: center;
  }
  .stol-trazena__sadrzaj {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 100%;
    animation: stol-trazena-fade 280ms ease-out both;
  }
  .stol-trazena__rijec {
    display: inline-block;
    box-sizing: border-box;
    margin: 0;
    padding: 8px 14px 6px;
    border: 2px solid var(--boja-kartica-rijeci-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-kartica-rijeci-pozadina);
    color: var(--boja-kartica-rijeci-tekst);
    font-family: var(--font-naslov);
    font-size: 27px;
    font-weight: 700;
    line-height: 1.35;
    letter-spacing: var(--razmak-slova-rijeci);
    text-transform: uppercase;
    white-space: nowrap;
  }
  .stol-trazena__tijelo {
    color: inherit;
  }
  .stol-trazena__zavrsetak {
    color: var(--boja-kartica-rijeci-isticanje);
    text-decoration: underline;
    text-decoration-color: var(--boja-kartica-rijeci-isticanje);
    text-decoration-thickness: from-font;
    text-underline-offset: 0.22em;
  }
  @keyframes stol-trazena-fade {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stol-trazena__sadrzaj {
      animation: none;
    }
  }
  @media (max-width: 999px) {
    .aktivna-partija-sadrzaj {
      --mobilna-greska-slot-visina: max(3.125rem, env(safe-area-inset-top, 0px));
    }
    .mobilni-trazena-iznad {
      display: block;
      margin: 0 0 8px;
    }
    .desktop-trazena {
      display: none;
    }
    .mobilni-gameplay-host--aktivan {
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      height: var(--mg-usable-height, auto);
      min-height: 0;
      max-height: var(--mg-usable-height, none);
      overflow: hidden;
      overscroll-behavior: contain;
      padding-bottom: 0;
    }
    .mobilni-scroll {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      min-height: 0;
      overflow: hidden;
      overscroll-behavior: contain;
      padding-inline: 16px;
    }
    .mobilna-rijec-zona {
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      justify-content: center;
      width: 100%;
      min-height: 0;
      padding-inline: 8px;
    }
    .mobilna-rijec-zona--uvod {
      overflow: hidden;
    }
    .mobilni-gameplay-host--aktivan .bijela-zona-igre {
      margin: 0;
      padding: 0;
    }
    .mobilni-gameplay-host--aktivan .mobilni-stol {
      flex: 0 0 auto;
    }
    :global(html:has(.mobilni-unos-host)),
    :global(body:has(.mobilni-unos-host)) {
      height: 100%;
      overflow: hidden;
    }
    :global(.stranica:has(.mobilni-unos-host)) {
      padding-inline: 0;
    }
    /* Obavijest prekriva oznaku načina igre, a rezervirani slot čuva prostor prije sjedala. */
    .mobilna-greska-slot {
      position: fixed;
      top: 0;
      right: 0;
      left: 0;
      z-index: 30;
      box-sizing: border-box;
      width: 100vw;
      width: 100dvw;
      max-width: 100vw;
      max-width: 100dvw;
      height: var(--mobilna-greska-slot-visina);
      min-height: var(--mobilna-greska-slot-visina);
      max-height: var(--mobilna-greska-slot-visina);
      margin: 0;
      padding: 0;
      pointer-events: none;
    }
    .mobilna-greska-rezerva {
      flex: 0 0 var(--mobilna-greska-slot-visina);
      order: -1;
      width: 100%;
      height: var(--mobilna-greska-slot-visina);
      min-height: var(--mobilna-greska-slot-visina);
    }
    .mobilna-greska-slot--prazan {
      /* Rezervirani prostor ostaje isti i kad nema obavijesti. */
      height: var(--mobilna-greska-slot-visina);
      min-height: var(--mobilna-greska-slot-visina);
      max-height: var(--mobilna-greska-slot-visina);
    }
    .mobilni-unos-greska {
      margin: 0 0 0.45rem;
      min-height: 2.75rem;
    }
    .mobilni-unos-greska :global(.poruka-poteza) {
      margin: 0;
    }
    .mobilni-unos-host {
      position: sticky;
      bottom: 0;
      z-index: 2;
      flex: 0 0 auto;
      box-sizing: border-box;
      width: 100%;
      margin: 0;
      margin-top: -18px;
      padding-top: 18px;
      padding-bottom: env(safe-area-inset-bottom, 0px);
      overflow: visible;
      background: transparent;
    }
    .mobilni-dock-info {
      position: absolute;
      inset: 0;
      z-index: 4;
      display: flex;
      flex-direction: column;
      align-items: stretch;
      box-sizing: border-box;
      /* 18 px prati padding-top hosta, da tekst krene na vrhu unosa. */
      padding: 18px 16px 12px;
      overflow: auto;
      pointer-events: none;
    }
    .mobilni-dock-info .mobilni-dock-stog {
      justify-content: flex-start;
    }
    .mobilni-dock-info :global(.zavrsni-sazetak) {
      padding-top: 0;
    }
    .mobilni-dock-stog {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      justify-content: center;
      gap: 8px;
      width: 100%;
      min-height: 0;
    }
    .mobilni-dock-stog :global(p),
    .mobilni-dock-info__tekst {
      display: block;
      width: 100%;
      max-width: none;
      margin: 0;
      text-align: center;
    }
    .mobilni-dock-rezerva > .mobilni-dock-stog {
      height: 100%;
      justify-content: flex-start;
      overflow: auto;
      box-sizing: border-box;
      padding: 0 16px 12px;
    }
    .mobilni-dock-rezerva .mobilni-dock-stog .mobilni-dock-stog {
      height: auto;
      overflow: visible;
      padding: 0;
    }
    .mobilni-dock-rezerva :global(.zavrsni-sazetak) {
      padding-top: 0;
    }
    .mobilni-dock-info :global(button) {
      pointer-events: auto;
    }
    .mobilni-dock-veza {
      position: absolute;
      inset: 0;
      z-index: 1;
      display: flex;
      align-items: flex-start;
      justify-content: center;
      margin: 0;
      padding-top: 18px;
      background: transparent;
      font-size: var(--tekst-baza);
      font-weight: 700;
    }
    .mobilni-dock-rezerva {
      overflow: hidden;
    }
    .mobilni-dock-stog :global(.sustav-bira-inline) {
      background: transparent;
      padding: 0;
    }
    .mobilni-promatrac .promatranje-traka {
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      gap: 6px;
      box-sizing: border-box;
      width: 100%;
      height: auto;
      margin: 0;
      padding: 0;
      border: 0;
      background: transparent;
      text-align: center;
    }
    .mobilni-promatrac .promatranje-traka p {
      max-width: none;
      margin: 0;
      line-height: 1.2;
      text-align: center;
    }
    .mobilni-promatrac .promatranje-akcije {
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 6px;
      width: 100%;
    }
  }
  .rijec-sadrzaj {
    animation: rijec-fade 220ms ease;
  }
  @keyframes rijec-fade {
    from { opacity: 0; transform: translateY(3px); }
    to { opacity: 1; transform: none; }
  }
  .priprema-partije {
    padding: 16px 0;
    color: var(--boja-tekst-sekundarni);
    text-align: center;
  }
  .promatranje-traka {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--razmak-12);
    margin: 16px 0 0;
    padding: 12px 14px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: 8px;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-baza);
  }
  .promatranje-akcije span {
    font-size: var(--tekst-baza);
  }
  .promatranje-traka button {
    flex-shrink: 0;
    padding: 10px 18px;
    border: 0;
    border-radius: 8px;
    background: var(--boja-akcent);
    color: #1a1815;
    font: inherit;
    font-size: var(--tekst-baza);
    font-weight: 700;
    line-height: 1.2;
    cursor: pointer;
  }
  .promatranje-traka button:hover,
  .promatranje-traka button:focus-visible {
    background: var(--boja-akcent-tekst);
  }
  .bijela-zona-igre {
    margin: 0 -16px;
    padding: 8px 24px 24px;
    background: transparent;
  }
  .trazena-slova {
    font-family: var(--font-naslov);
    font-size: var(--tekst-rijec-stola);
    font-weight: 700;
  }
  .trazena-slova strong {
    color: var(--boja-isticanje-slova);
    background: #1a1815;
    padding: 2px 8px;
    border-radius: 6px;
  }
  .trazena-slova-istaknuta {
    display: inline-block;
    margin-left: 4px;
    color: var(--boja-isticanje-slova);
    background: #1a1815;
    padding: 2px 8px;
    border-radius: 6px;
    font-family: var(--font-naslov);
    font-size: var(--tekst-rijec-stola);
    line-height: 1.1;
  }
  .kontekst-rijeci {
    margin: 6px 0 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
    font-weight: 400;
  }
  .obavijest-igre {
    margin-top: 12px;
    text-align: center;
  }
  .sustav-dodijelio-slot {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    min-height: 1.7rem;
    margin: 0 0 2px;
  }
  .sustav-dodijelio-inline {
    display: inline-flex;
    align-items: baseline;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.35em;
    margin: 0;
    text-align: center;
    line-height: 1.2;
    animation: sustav-dodijelio-ulaz 280ms ease-out both;
  }
  .sustav-dodijelio-tekst {
    color: var(--boja-isticanje-tekst);
    font-size: clamp(0.95rem, 2vw, 1.05rem);
    font-weight: 700;
    letter-spacing: 0.01em;
  }
  .sustav-dodijelio-rijec {
    font-family: var(--font-naslov);
    font-size: clamp(1.1rem, 2.6vw, 1.35rem);
    font-weight: 800;
    letter-spacing: 0.02em;
    color: var(--boja-tekst-osnovni);
    background: transparent;
    padding: 0;
    border-radius: 0;
  }
  .sustav-dodijelio-tijelo {
    color: var(--boja-tekst-osnovni);
  }
  .sustav-dodijelio-zavrsetak {
    display: inline-block;
    margin-left: 0.04em;
    padding: 0.04em 0.14em 0.02em;
    border-radius: 0.2em;
    color: var(--boja-isticanje-slova);
    background: #1a1815;
    text-decoration: underline;
    text-decoration-color: var(--boja-isticanje-slova);
    text-decoration-thickness: from-font;
    text-underline-offset: 0.08em;
  }
  @keyframes sustav-dodijelio-ulaz {
    from {
      opacity: 0;
      transform: translateY(8px) scale(0.96);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }
  .trenutna-rijec {
    color: var(--boja-tekst-osnovni);
    font-size: 18px;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: 0.12em;
  }
  .trenutna-rijec-zavrsetak {
    color: var(--boja-isticanje-slova);
  }
  .sustav-bira-inline {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 8px 0;
    background: var(--boja-pozadina-podloga);
    text-align: center;
  }
  .osobni-razlog-mrtvih-slova {
    max-width: 36rem;
    margin: 0 auto 8px;
    color: var(--boja-akcent);
    font-family: var(--font-naslov);
    font-size: clamp(1.25rem, 4vw, 1.75rem);
    font-weight: 800;
    line-height: 1.25;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .sustav-bira-tko {
    max-width: 28ch;
    margin: 0 auto;
    color: var(--boja-tekst-osnovni);
    font-family: var(--font-naslov);
    font-size: clamp(1.15rem, 3.4vw, 1.45rem);
    font-weight: 700;
    line-height: 1.35;
    text-align: center;
  }
  .sustav-bira-rijec {
    letter-spacing: var(--razmak-slova-rijeci);
    text-transform: uppercase;
    white-space: nowrap;
  }
  .sustav-bira-rijec-kraj {
    color: var(--boja-kartica-rijeci-isticanje);
    text-decoration: underline;
    text-decoration-color: var(--boja-kartica-rijeci-isticanje);
    text-decoration-thickness: from-font;
    text-underline-offset: 0.22em;
  }
  .sustav-bira-obrazlozenje {
    max-width: 620px;
    margin: 0 auto;
    color: var(--boja-tekst-osnovni);
    font-family: var(--font-naslov);
    font-size: clamp(1.25rem, 3.6vw, 1.7rem);
    font-weight: 700;
    line-height: 1.2;
  }
  .igrac-ispao {
    color: var(--boja-akcent);
  }
  .igrac-bod {
    display: inline;
    color: var(--boja-isticanje-slova);
  }
  .sustav-bira-najava {
    margin: 0;
    color: var(--boja-tekst-osnovni);
    font-family: var(--font-naslov);
    font-size: calc(var(--tekst-baza) * 1.2);
    font-weight: 700;
  }
  .sustav-bira-tekst {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-family: var(--font-naslov);
    font-size: calc(var(--tekst-baza) * 1.35);
  }
  .sustav-bira-tekst strong {
    color: var(--boja-isticanje-slova);
    display: inline;
    font-size: inherit;
    line-height: 1;
  }
  form {
    display: block;
  }
  .zona-poteza.zona-poteza-neaktivna .unos-rijeci {
    border-color: color-mix(in srgb, var(--boja-obrub-jaci) 70%, transparent);
    background: color-mix(in srgb, var(--boja-povrsina-3) 55%, transparent);
    filter: grayscale(0.35);
  }
  .zona-poteza.zona-poteza-neaktivna .prefiks-unosa,
  .zona-poteza.zona-poteza-neaktivna .unos-rijeci input {
    color: var(--boja-tekst-sekundarni);
  }
  .zona-poteza.zona-poteza-neaktivna .unos-rijeci input::placeholder {
    color: var(--boja-tekst-sekundarni);
    opacity: 1;
  }
  .zona-poteza.zona-poteza-neaktivna .potez-gumbi button:disabled {
    opacity: 0.48;
    filter: grayscale(0.25);
  }
  .mobilni-kontekst { display: none; }
  .mobilni-zaglavlje { display: none; }
  .mobilni-timer-crta { display: none; }
  .mobilni-tvoj-red { display: none; }
  .mobilni-unos-blok { display: contents; }
  .mobilni-poseban-uvjet { display: none; }
  /* #158: potpuna vizualna izolacija + scroll lock (klasa na html/body). */
  :global(html.mobilni-fokus-pozadina),
  :global(body.mobilni-fokus-pozadina) {
    overflow: hidden;
    overscroll-behavior: none;
    touch-action: none;
  }
  :global(body.mobilni-fokus-pozadina) .aktivna-partija-sadrzaj {
    pointer-events: none;
    user-select: none;
  }
  .zona-poteza:global(.mobilni-potez) {
    position: fixed;
    z-index: 1100;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    gap: 8px;
    margin: 0;
    padding: 0 10px 8px;
    overflow-y: auto;
    overscroll-behavior: none;
    pointer-events: auto;
    border: 1px solid color-mix(in srgb, var(--boja-obrub-jaci) 55%, transparent);
    border-radius: var(--radijus-kontrola);
    /* Potpuno neprozirna solid podloga — bez alpha / color-mix s --boja-zastor. */
    background: var(--boja-povrsina-3);
    box-shadow: var(--sjena-modal);
    /* Bez ulazne/izlazne animacije — neposredan stabilan prikaz. */
  }
  :global(.mobilni-potez) .mobilni-zaglavlje {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    box-sizing: border-box;
    width: calc(100% + 20px);
    margin: 0 -10px;
    padding: 6px 12px;
    min-height: 2.1rem;
    overflow: hidden;
    border-radius: 11px 11px 0 0;
    background: color-mix(in srgb, var(--boja-povrsina-3) 88%, #000);
  }
  :global(.mobilni-potez) .mobilni-zaglavlje--timer {
    background: color-mix(in srgb, var(--boja-povrsina-3) 70%, #000);
  }
  :global(.mobilni-potez) .mobilni-tvoj-red {
    position: relative;
    z-index: 1;
    display: block;
    margin: 0;
    padding: 0 3.6rem;
    color: var(--boja-uspjeh-tekst);
    font-family: var(--font-naslov);
    font-size: 0.92rem;
    font-weight: 800;
    letter-spacing: 0.1em;
    line-height: 1.15;
    text-align: center;
  }
  /*
   * Fill-timer: tekst leži preko žutog punjenja i tamne/svijetle podloge.
   * Krem + tamni obris drži kontrast u obje teme i na oba dijela trake.
   */
  :global(.mobilni-potez) .mobilni-zaglavlje--timer .mobilni-tvoj-red {
    color: var(--boja-krem);
    text-shadow:
      -1px -1px 0 #0f3b31,
      1px -1px 0 #0f3b31,
      -1px 1px 0 #0f3b31,
      1px 1px 0 #0f3b31,
      0 0 3px rgb(15 59 49 / 75%);
  }
  :global(.mobilni-potez) .mobilni-zaglavlje:not(.mobilni-zaglavlje--timer) .mobilni-tvoj-red {
    padding-inline: 0;
  }
  :global(.mobilni-potez) .mobilni-timer-crta {
    display: block;
    position: absolute;
    inset: 0;
    width: auto;
    flex: none;
    pointer-events: none;
  }
  :global(.mobilni-potez) .mobilni-kontekst {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    /* Optički: underline / kap-height čine riječ previsokom; lagani pomak dolje. */
    padding-top: 0.85rem;
    min-height: 0;
    font-size: 16px;
    line-height: 1.2;
    overflow-wrap: anywhere;
    container-type: size;
  }
  :global(.mobilni-potez) .mobilni-poseban-uvjet {
    display: block;
    margin: 0;
    max-width: 28ch;
    color: var(--boja-tekst-sekundarni);
    font-size: 14px;
    font-weight: 600;
    line-height: 1.3;
    text-align: center;
  }
  :global(.mobilni-potez) .mobilna-trenutna-rijec {
    display: block;
    width: 100%;
    min-width: 0;
    flex: 0 1 auto;
    text-align: center;
  }
  :global(.mobilni-potez) .mobilna-trenutna-rijec :global(.trenutna-rijec) {
    font-size: clamp(1.85rem, 18.5cqh, 2.95rem);
    font-weight: 800;
    line-height: 1.15;
    letter-spacing: 0.12em;
  }
  :global(.mobilni-potez) .mobilna-trenutna-rijec.duga :global(.trenutna-rijec) {
    font-size: clamp(1.55rem, 15cqh, 2.35rem);
  }
  :global(.mobilni-potez) .mobilna-trenutna-rijec.vrlo-duga :global(.trenutna-rijec) {
    font-size: clamp(1.3rem, 12.5cqh, 1.95rem);
  }
  :global(.mobilni-potez) .mobilna-trenutna-rijec :global(.trenutna-rijec-zavrsetak) {
    text-decoration: underline;
    text-decoration-thickness: 0.12em;
    text-underline-offset: 0.14em;
  }
  .mobilna-trenutna-rijec { min-width: 0; flex: 1 1 0; text-align: left; }
  @media (max-width: 999px) {
    .mobilni-kontekst {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px 12px;
      margin-bottom: 6px;
      font-size: 16px;
      line-height: 20px;
      overflow-wrap: anywhere;
    }
  }
  :global(.mobilni-potez) .mobilni-unos-blok {
    display: flex;
    flex: none;
    flex-direction: column;
    gap: 6px;
    width: 100%;
  }
  :global(.mobilni-potez) .potez-gumbi { margin: 0; }
  :global(.mobilni-potez) .potez-gumbi button { margin: 0; }
  /* Bez prazne rezerve; poruka (ako postoji) sama određuje visinu u normalnom toku. */
  :global(.mobilni-potez) .poruka-poteza-slot {
    position: static;
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    min-height: 0;
    height: auto;
    margin: 0;
    padding: 0;
    overflow-wrap: anywhere;
  }
  :global(.mobilni-potez) .poruka-poteza {
    margin: 0;
    max-width: 100%;
    font-size: 16px;
    line-height: 1.2;
    text-align: center;
  }
  :global(.mobilni-potez) .poruka-poteza .odbijena-rijec {
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  .unos-rijeci {
    position: relative;
    display: flex;
    align-items: center;
    width: 100%;
    height: 44px;
    padding: 0 16px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina-3);
    font-family: var(--font-naslov);
    font-size: 18px;
    font-weight: 600;
    letter-spacing: 0.12em;
  }
  .desktop-cekanje-reda {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    padding: 0 16px;
    color: var(--boja-tekst-sekundarni);
    font: inherit;
    font-weight: 600;
    letter-spacing: inherit;
    pointer-events: none;
  }
  .unos-status-ispao {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-height: 44px;
    margin: 8px 0 0;
    color: var(--boja-tekst-sekundarni);
    font-family: var(--font-naslov);
    font-size: 18px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-align: center;
  }
  .prefiks-unosa {
    flex: 0 0 auto;
    color: var(--boja-isticanje-slova);
    font-weight: inherit;
    text-transform: uppercase;
  }
  .unos-rijeci input {
    min-width: 0;
    flex: 1;
    height: 100%;
    padding: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--boja-tekst-osnovni);
    font: inherit;
    letter-spacing: inherit;
  }
  .unos-rijeci input:not(:disabled) {
    text-transform: uppercase;
  }
  .unos-rijeci.unos-ima-gresku {
    border-color: var(--boja-akcent);
    background: var(--boja-poraz-pozadina);
    animation: podrhtavanje-unosa 220ms ease-in-out;
  }
  .poruka-poteza-slot {
    display: flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 100%;
    min-height: 2.6em;
    margin: 0;
    padding: 0 4px;
  }
  .prijava-uz-gresku {
    margin: 0 0 0 0.65em;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--boja-isticanje-slova);
    font: inherit;
    font-weight: 800;
    cursor: pointer;
  }

  .prijava-uz-gresku:disabled {
    cursor: default;
  }

  .prijava-uz-gresku-poruka {
    margin-left: 0.45em;
    color: var(--boja-crvena);
    font-weight: 700;
  }

  .prijava-rijeci-igra {
    width: 100%;
    margin-top: 8px;
  }

  .soft-feedback-ucitavanje {
    margin: 0 auto 12px;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
    text-align: center;
  }

  .soft-feedback-ponovi {
    display: block;
    margin: 0 auto 12px;
    padding: 8px 14px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: 6px;
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .poruka-poteza {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    margin: 0;
    color: var(--boja-bot-oznaka);
    font-size: var(--tekst-baza);
    font-weight: 600;
    line-height: 1.3;
    text-align: center;
  }
  .poruka-poteza__ikona {
    flex: none;
    width: 33.6px;
    height: 33.6px;
    margin-right: -6px;
    object-fit: contain;
  }
  .poruka-poteza__tekst {
    display: inline-flex;
    align-items: center;
    flex-wrap: nowrap;
    gap: 0.3em;
    min-width: 0;
    white-space: nowrap;
  }
  .poruka-poteza strong {
    font-size: 1.08em;
    font-weight: 800;
  }
  .poruka-poteza .odbijena-rijec {
    font-size: 20px;
    font-weight: 800;
    color: var(--boja-isticanje-slova);
  }
  @keyframes podrhtavanje-unosa {
    0%, 100% { transform: translateX(0); }
    25% { transform: translateX(-5px); }
    75% { transform: translateX(5px); }
  }
  form button {
    width: 100%;
    height: 44px;
    margin-top: 8px;
    border: 0;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-weight: 600;
    cursor: pointer;
  }
  .potez-gumbi {
    display: flex;
    gap: 8px;
    width: 100%;
  }
  .potez-gumbi button {
    width: 100%;
    margin-top: 8px;
    font: inherit;
    font-size: var(--tekst-baza);
    letter-spacing: 0.06em;
  }
  .potez-gumbi button.ne-znam-gumb {
    flex: 1 1 34%;
    min-width: 0;
    background: transparent;
    border: 1px solid var(--boja-akcent);
    color: var(--boja-akcent-tekst);
    font-size: var(--tekst-sitni);
    font-weight: 600;
  }
  .potez-gumbi button.ne-znam-gumb--ikona {
    flex: 0 0 auto;
    width: 48px;
    min-width: 48px;
    height: 48px;
    padding: 0;
    border: 0;
    background: transparent;
    letter-spacing: 0;
  }
  .potez-gumbi button.posalji-gumb {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: 2 1 66%;
    min-width: 0;
    padding: 0 1.15em;
    transition: background-color 180ms ease, color 180ms ease;
  }
  .potez-gumbi button.posalji-gumb--ikona {
    background: transparent;
    padding: 0 0.35em;
    letter-spacing: 0;
  }
  .potez-gumb-ikona {
    display: block;
    width: 48px;
    height: 48px;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
  }
  .posalji-sadrzaj {
    display: inline-flex;
    align-items: center;
    gap: 0.65em;
    max-width: 100%;
    min-width: 0;
  }
  .posalji-sadrzaj--skriven {
    display: none;
  }
  .posalji-status {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    min-width: 0;
    font-weight: 700;
    white-space: nowrap;
  }
  .posalji-labela {
    flex: 0 1 auto;
    min-width: 0;
  }
  /* Odbijeno: ista širina/pozicija gumba — bez layout shifta lijevo. Tekst
     i ikona se križano stapaju; ikona ostaje u DOM-u da gumb ne poskoči. */
  .potez-gumbi button.posalji-gumb {
    position: relative;
    height: 48px;
    transition: background-color 180ms ease, color 180ms ease;
  }
  .potez-gumbi button.posalji-gumb .posalji-sadrzaj,
  .potez-gumbi button.posalji-gumb .posalji-status {
    transition: opacity 160ms ease;
  }
  .potez-gumbi button.posalji-gumb.posalji-odbijen .posalji-sadrzaj,
  .potez-gumbi button.posalji-gumb.posalji-odbijen .posalji-status {
    transition-delay: 0ms;
  }
  .potez-gumbi button.posalji-gumb .posalji-status {
    position: absolute;
    inset: 0;
  }
  .potez-gumbi button.posalji-gumb.posalji-odbijen {
    background: var(--boja-akcent);
    color: #1a1815;
  }
  .potez-gumbi button.posalji-gumb.posalji-odbijen:disabled {
    opacity: 1;
    cursor: default;
  }
  .potez-gumbi button.posalji-gumb.posalji-rijec-ne-postoji,
  .potez-gumbi button.posalji-gumb.posalji-rijec-ne-postoji:disabled {
    background: color-mix(in srgb, var(--boja-akcent) 22%, var(--boja-povrsina-3));
    border: 1px solid var(--boja-akcent);
    color: var(--boja-akcent-tekst);
    opacity: 1;
    cursor: default;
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
  form button:disabled,
  .unos-rijeci:has(input:disabled) {
    cursor: wait;
    opacity: 0.65;
  }
  .povijest-partije {
    margin: 12px 0 20px;
    padding: 12px 16px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina-2);
  }
  .povijest-naslov {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    padding: 0;
    border: 0;
    background: none;
    color: var(--boja-tekst-naslov);
    font: inherit;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
  }
  .povijest-naslov span:last-child {
    color: var(--boja-isticanje-slova);
    font-size: 1.35rem;
  }
  .povijest-partije ol {
    margin: 0;
    padding-left: 22px;
  }
  .povijest-partije li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px solid var(--boja-obrub);
    font-size: var(--tekst-mali);
  }
  .povijest-partije li span {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .ucitaj-jos-poteza {
    margin-top: 12px;
    padding: 8px 12px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: 6px;
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    cursor: pointer;
  }

  .ucitaj-jos-poteza:disabled { cursor: wait; opacity: 0.65; }
  @media (max-width: 999px) {
    form button,
    .unos-rijeci {
      width: 100%;
    }
  }
  .desktop-unos-omot {
    display: contents;
  }
  .mobilni-unos-greska {
    margin: 0 0 0.45rem;
    min-height: 2.75rem;
  }
  .mobilni-unos-greska:empty {
    min-height: 2.75rem;
  }
  .mobilni-unos-greska :global(.poruka-poteza) {
    margin: 0;
  }
  .napusti-igru {
    position: fixed;
    z-index: 20;
    top: max(10px, env(safe-area-inset-top, 0px));
    right: var(--razmak-12);
    display: inline-flex;
    align-items: center;
    justify-content: flex-end;
    box-sizing: border-box;
    width: 44px;
    height: 44px;
    margin: 0;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--boja-krem);
    font-family: var(--font-naslov);
    font-size: 15px;
    font-weight: 700;
    line-height: 1;
    overflow: visible;
    cursor: pointer;
  }
  /* Desni prozirni rub platna, da manji X sjedne na desni rub entera. */
  .napusti-igru img {
    width: calc(28px * 1.3);
    height: calc(28px * 1.3);
    object-fit: contain;
    transform: translateX(calc(28px * 1.3 * 33 / 256));
    pointer-events: none;
    user-select: none;
  }
  .mobilni-unos-host {
    width: 100%;
    margin: 0;
  }
  @media (min-width: 1000px) {
    .igraci-red {
      /* Toast nagrade je fiksiran gore i inače sječe avatare. */
      padding-top: 140px;
    }
    .mobilni-unos-host {
      display: none;
    }
    form.zona-poteza {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      column-gap: 56px;
      row-gap: 4px;
      margin-top: 32px;
    }
    form.zona-poteza-ceka-red {
      grid-template-columns: minmax(0, 1fr);
    }
    form.zona-poteza-ceka-red .poruka-poteza-slot {
      display: none;
    }
    form.zona-poteza-ceka-red .unos-rijeci {
      grid-column: 1;
      grid-row: 1;
    }
    form button,
    .unos-rijeci {
      width: 100%;
    }
    form button {
      margin-top: 0;
    }
    form .poruka-poteza-slot {
      grid-column: 1 / -1;
      grid-row: 2;
      align-self: start;
      justify-content: flex-start;
      min-height: 2.6em;
      padding-left: 0;
    }
    form .poruka-poteza {
      justify-content: flex-start;
      flex-wrap: nowrap;
      text-align: left;
      white-space: nowrap;
    }
    form .poruka-poteza__ikona {
      width: 42px;
      height: 42px;
      margin-right: -9px;
    }
    /* Omot ostaje contents: input i gumbi dijele prvi red, poruka stoji ispod. */
    .desktop-unos-omot {
      display: contents;
    }
    form.zona-poteza .unos-rijeci {
      grid-column: 1;
      grid-row: 1;
      height: 56px;
    }
    form.zona-poteza .potez-gumbi {
      grid-column: 2;
      grid-row: 1;
      align-self: center;
      justify-content: flex-end;
      width: max-content;
      height: 56px;
    }
    .potez-gumbi {
      align-items: center;
      gap: 8px;
    }
    .potez-gumbi button {
      margin-top: 0;
      letter-spacing: 0.03em;
    }
    .potez-gumbi button.ne-znam-gumb--ikona {
      position: relative;
      overflow: hidden;
      flex: 0 0 56px;
      width: 56px;
      min-width: 56px;
      height: 56px;
      padding: 0;
      align-self: center;
    }
    /* Narisani kvadrat je 186 px u platnu 256; izrez ga spušta na dno reda od 56 px. */
    .potez-gumbi button.ne-znam-gumb--ikona .potez-gumb-ikona {
      position: absolute;
      width: calc(56px * 256 / 186);
      height: calc(56px * 256 / 186);
      max-width: none;
      left: calc(-56px * 37 / 186);
      top: calc(-56px * 36 / 186);
    }
    .potez-gumbi button.posalji-gumb {
      flex: 0 0 auto;
      width: auto;
      min-width: 136px;
      height: 56px;
      padding: 0 4px;
    }
    .potez-gumbi button.posalji-gumb--ikona {
      padding: 0 4px;
      overflow: visible;
    }
    .posalji-streak {
      position: relative;
      z-index: 1;
    }
    .posalji-sadrzaj {
      gap: 0.75em;
    }
  }
  .reakcija-oblak,
  .rijec-oblak {
    display: inline-block;
    width: max-content;
    max-width: min(180px, calc(50vw - 24px));
    padding: 5px 9px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    font-size: var(--tekst-mikro);
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .reakcija-oblak {
    position: relative;
    z-index: 1000;
    margin-top: 4px;
    max-width: min(260px, calc(100vw - 32px));
    /* Manji od rijec-oblaka: reakcija je sporedni signal. */
    font-size: 14px;
    font-weight: 700;
    line-height: 1.25;
    white-space: nowrap;
    overflow-wrap: normal;
    animation: reakcija-dolazak 3.5s ease both;
  }

  @media (min-width: 1000px) {
    .reakcije-overlay {
      max-width: 360px;
    }

    .reakcija-oblak {
      max-width: 360px;
      font-size: 16px;
    }
  }
  .rijec-oblak {
    position: absolute;
    left: 50%;
    bottom: calc(100% + 2px);
    z-index: 1000;
    box-sizing: border-box;
    width: max-content;
    max-width: 100%;
    padding: 4px 8px 3px;
    border: none;
    border-radius: var(--radijus-kontrola);
    background: #1a1815;
    color: var(--boja-krem);
    font-family: var(--font-naslov);
    /* Veći od reakcija-oblaka: trenutna riječ je glavni signal. */
    font-size: 22px;
    font-weight: 700;
    line-height: 1.4;
    text-transform: uppercase;
    text-align: center;
    transform: translateX(-50%);
    /* Gameplay signal — animacija ostaje i uz reduced motion. */
    animation: rijec-oblak-dolazak 300ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .rijec-oblak .trenutna-rijec {
    color: var(--boja-krem);
    font-size: inherit;
    line-height: inherit;
    letter-spacing: var(--razmak-slova-rijeci);
  }
  .rijec-oblak .trenutna-rijec-zavrsetak {
    color: var(--boja-zuta-krema);
    text-decoration: underline;
    text-decoration-color: var(--boja-zuta-krema);
    text-decoration-thickness: from-font;
    text-underline-position: from-font;
    text-underline-offset: 0.22em;
  }
  .reakcija-oblak::after {
    content: '';
    position: absolute;
    left: 50%;
    top: -5px;
    width: 8px;
    height: 8px;
    border-left: 1px solid var(--boja-obrub-jaci);
    border-top: 1px solid var(--boja-obrub-jaci);
    background: var(--boja-povrsina);
    transform: translateX(-50%) rotate(45deg);
  }
  .rijec-oblak::after {
    content: '';
    position: absolute;
    left: 50%;
    bottom: -5px;
    width: 8px;
    height: 8px;
    border: none;
    background: #1a1815;
    transform: translateX(-50%) rotate(45deg);
  }
  @keyframes reakcija-dolazak {
    0% { opacity: 0; transform: translateY(6px) scale(0.92); }
    8%, 88% { opacity: 1; transform: translateY(0) scale(1); }
    100% { opacity: 0; transform: translateY(-4px) scale(0.96); }
  }
  @keyframes rijec-oblak-dolazak {
    from { opacity: 0; transform: translateX(-50%) translateY(8px) scale(0.84); }
    to { opacity: 1; transform: translateX(-50%) translateY(0) scale(1); }
  }
  .gost-poruka {
    background: var(--boja-isticanje-slova);
    color: #1a1815;
    padding: 8px 12px;
    border-radius: 6px;
  }
  .privatna-obavijest {
    margin: 24px 0 0;
    background: var(--boja-zlato-pozadina);
    border: 1px solid var(--boja-zlato-obrub);
    color: var(--boja-zlato-tekst);
    padding: 10px 14px;
    border-radius: 8px;
    font-weight: 600;
  }
  @media (min-width: 1000px) {
    .igraci-red {
      position: sticky;
      top: 0;
      z-index: 10;
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  .igraci-red.dvoboj {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  /* Troboj: na mobitelu 2 u redu; 3 stupca tek na širem ekranu. */
  .igraci-red.troboj {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  @media (min-width: 1000px) {
    .igraci-red.troboj {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  .dokaz-zona {
    margin: 0 0 12px;
    padding: 8px 0;
    background: transparent;
    border: 0;
    text-align: center;
  }
  .dokaz-naslov {
    max-width: 620px;
    margin: 0 auto;
    font-size: calc(16px * 1.35);
    font-weight: 600;
    line-height: 1.2;
    color: var(--boja-tekst-osnovni);
    text-align: center;
  }
  .dokaz-ishod {
    margin: 0 0 10px;
    font-weight: 700;
    color: var(--boja-mint-tamni);
  }
  @media (min-width: 1000px) {
    .unos-rijeci { font-size: 22px; }
    .ime-igraca { font-size: 19px; }
    .rang-razina { font-size: 14px; }
    .red-label { font-size: 18px; min-height: 45px; }
    .trenutna-rijec { font-size: 20px; }
    .rijec-oblak { font-size: 26px; }
  }
  @media (max-height: 500px) and (min-width: 500px) {
    .igraci-red { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .igraci-red.dvoboj { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .igraci-red.troboj { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @media (max-height: 500px) and (min-width: 1000px) {
    .igraci-red.troboj { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  .plasmani-lista {
    list-style: none;
    margin: 24px 0 0;
    padding: 0;
  }
  .plasmani-lista li {
    display: flex;
    align-items: center;
    gap: 12px;
    background: var(--boja-povrsina);
    border-radius: var(--radijus-kartica);
    padding: 12px 16px;
    margin-bottom: 8px;
  }
  .plasmani-lista li.pobjednik {
    background: var(--boja-isticanje-slova);
    color: #1a1815;
    font-weight: bold;
  }
  .plasmani-lista li.pobjednik .oznaka-ti {
    background: #1a1815;
    border-color: #1a1815;
    color: var(--boja-isticanje-slova);
  }
  .plasmani-lista li.pobjednik .oznaka-tezine-bota {
    border-color: #1a1815;
    background: #1a1815;
    color: var(--boja-isticanje-slova);
  }
  .plasmani-lista li.pobjednik :global(.nadimak-bota) {
    color: inherit;
  }
  .plasmani-lista li.pobjednik .plasman-ocjena img {
    filter: drop-shadow(0 0 0.5px #1a1815) brightness(0.55) contrast(1.2);
  }
  .plasman-broj {
    font-family: var(--font-naslov);
    font-size: 18px;
    width: 24px;
  }
  .plasman-ime {
    display: inline-flex;
    flex: 1;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .plasman-ime-redak {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .plasman-ime-redak .nadimak {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .plasman-ime-redak a.nadimak {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .plasman-ime-redak a.nadimak:hover {
    text-decoration-thickness: 2px;
  }
  .plasman-ocjena {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    margin-left: 8px;
    white-space: nowrap;
  }
  .plasman-ocjena img { width: 14px; height: 14px; object-fit: contain; }
  .plasman-bodovi {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
    white-space: nowrap;
  }
  .plasmani-lista li.pobjednik .plasman-bodovi { color: inherit; }
  @media (max-width: 999px) {
    .plasmani-lista li {
      flex-wrap: wrap;
      gap: 6px 10px;
    }
    .plasman-ime {
      flex: 1 1 calc(100% - 44px);
    }
    .plasman-bodovi {
      flex-basis: 100%;
      padding-left: 34px;
    }
    .ocjena-igre-zavrsna {
      align-items: flex-start;
      row-gap: 10px;
    }
  }
  .sanducic-zavrsni-sazetak {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin: 20px 0 0;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid color-mix(in srgb, var(--boja-akcent) 35%, transparent);
    background: color-mix(in srgb, var(--boja-akcent) 8%, transparent);
    font-weight: 600;
  }

  .sanducic-zavrsni-sazetak a {
    color: var(--boja-akcent);
    font-weight: 700;
  }

  .partija-zavrsena-info {
    display: grid;
    gap: 16px;
    justify-items: start;
    max-width: 36rem;
    margin: 48px auto;
    padding: 0 16px;
  }
  .partija-zavrsena-info .page-title {
    margin: 0;
  }
  .partija-zavrsena-info p {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    line-height: 1.45;
  }
  .kraj-akcije {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    margin-top: 24px;
    margin-bottom: 0;
  }
  .trening-ishod {
    margin: 8px 0 0;
    font-size: clamp(22px, 3vw, 28px);
    font-weight: 800;
    color: var(--boja-tekst-osnovni);
  }
  .kraj-donje-praznine { height: 100px; }
  .zavrsni-chunk-mjesto {
    margin: 16px 0;
    padding: 14px 16px;
    min-height: 72px;
    border: 1px solid var(--boja-obrub);
    border-radius: 10px;
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-sekundarni);
  }
  .zavrsni-chunk-mjesto p { margin: 0 0 8px; }
  .zavrsni-chunk-mjesto button {
    padding: 6px 12px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: 6px;
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    cursor: pointer;
  }
  .panel-prijava-igraca-ucitavanje {
    margin: 16px 0;
    border: 1px solid var(--boja-obrub);
    border-radius: 10px;
    background: var(--boja-povrsina-2);
  }
  .panel-prijava-igraca-ucitavanje .naslov {
    display: flex;
    width: 100%;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 14px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 700;
    text-align: left;
    cursor: pointer;
  }
  .panel-prijava-igraca-ucitavanje .greska {
    margin: 0 14px 12px;
    color: var(--boja-upozorenje, #c44);
  }
  .bot-debug-gumb-ucitavanje {
    position: fixed;
    top: 12px;
    left: 12px;
    z-index: 25;
    padding: 6px 10px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: 6px;
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-osnovni);
    font-size: var(--tekst-sitni);
    cursor: pointer;
    box-shadow: var(--sjena-modal);
  }
  .bot-debug-gumb-ucitavanje:disabled {
    opacity: 0.7;
    cursor: wait;
  }
  @media (max-width: 999px) {
    .bot-debug-gumb-ucitavanje {
      display: none !important;
    }
  }
  .igraj-opet-gumb {
    display: inline-block;
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    text-decoration: none;
    padding: 10px 24px;
    border-radius: var(--radijus-kontrola);
    font-weight: bold;
  }
  .sporedni-gumb {
    display: inline-block;
    background: transparent;
    border: 2px solid var(--boja-obrub-jaci);
    color: var(--boja-tekst-osnovni);
    text-decoration: none;
    padding: 10px 24px;
    border-radius: var(--radijus-kontrola);
    font-weight: bold;
  }
  .prijavi-btn {
    margin-left: 8px;
    padding: 4px 8px;
    font-size: var(--tekst-sitni);
    background: var(--boja-akcent);
    color: #1a1815;
    border: none;
    border-radius: 4px;
    cursor: pointer;
  }
  .prijavi-btn:hover {
    background: var(--boja-akcent-tekst);
  }

  .dijalog-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: var(--boja-zastor);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2000;
  }
  .tutorial-prijedlozi {
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
    display: flex;
    justify-content: center;
    gap: 12px;
    font-weight: 800;
    color: var(--boja-akcent);
  }

  .dijalog {
    background: var(--boja-povrsina);
    border-radius: 8px;
    padding: 20px;
    max-width: 400px;
    width: 90%;
    box-shadow: var(--sjena-modal);
  }

  .dijalog h3 {
    margin-top: 0;
    margin-bottom: 16px;
  }

  .dijalog-opis {
    margin: 0 0 4px;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-baza);
    line-height: 1.4;
  }

  .dijalog-gumbi {
    display: flex;
    gap: 8px;
    margin-top: 16px;
    justify-content: flex-end;
  }

  .dijalog button {
    padding: 8px 16px;
    border: none;
    border-radius: var(--radijus-kontrola);
    cursor: pointer;
    font-size: var(--tekst-baza);
  }

  .dijalog button:first-child {
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
  }

  .dijalog button:first-child:hover {
    opacity: 0.85;
  }

  .dijalog button:last-child {
    background: var(--boja-povrsina-3);
    color: var(--boja-tekst-osnovni);
  }

  .dijalog button:last-child:hover {
    background: var(--boja-obrub);
  }
  .potvrda-ne-znam .sporedni-dijalog-gumb,
  .potvrda-napusti .sporedni-dijalog-gumb {
    border: 1px solid var(--boja-obrub-jaci);
    background: transparent;
    color: var(--boja-tekst-osnovni);
  }
  .potvrda-ne-znam .sporedni-dijalog-gumb:hover,
  .potvrda-napusti .sporedni-dijalog-gumb:hover,
  .potvrda-ne-znam .sporedni-dijalog-gumb:focus-visible,
  .potvrda-napusti .sporedni-dijalog-gumb:focus-visible {
    background: transparent;
    border-color: var(--boja-isticanje-slova);
    color: var(--boja-isticanje-slova);
  }
  .potvrda-ne-znam .potvrdi-dijalog-gumb,
  .potvrda-napusti .potvrdi-dijalog-gumb {
    background: var(--boja-akcent);
    color: #1a1815;
  }
  .potvrda-ne-znam .potvrdi-dijalog-gumb:hover,
  .potvrda-ne-znam .potvrdi-dijalog-gumb:focus-visible,
  .potvrda-napusti .potvrdi-dijalog-gumb:hover,
  .potvrda-napusti .potvrdi-dijalog-gumb:focus-visible {
    background: var(--boja-akcent-tekst);
  }
  @media (prefers-reduced-motion: reduce) {
    .rijec-sadrzaj,
    .reakcija-oblak,
    .avatar-animacija,
    .avatar-omot.avatar-nemiran .avatar-animacija {
      animation: none;
    }
    /* Potres odbijene riječi i pojava "Odbijeno" su obratna informacija —
       ostaju vidljivi i uz reduced motion (kao mobilni input). */
    .igraci-red li.naPotezu {
      animation: none;
    }
  }
</style>

{#if jeTutorial && tutorialKorak && !stanje.treningNeaktivnost?.upozorenje}
  <TutorialSpotlight
    tekst={tutorialTekst}
    dohvatiCiljeve={tutorialCiljevi}
    dohvatiStrelicuCilj={tutorialStrelicaCilj}
    polozaj={tutorialKorak === 'unos' ? 'gore' : tutorialKorak === 'predaja' ? 'predaja' : 'sredina'}
    gumbTekst={tutorialKorak === 'zavrsetak' ? PORUKE.tutorialVidiNacineIgranja : PORUKE.tutorialRazumijem}
    prethodnaRijec={tutorialKorak === 'prilika' ? (stanje.zadnjaRijec ?? '') : ''}
    predlozenaRijec={tutorialKorak === 'prilika' ? (stanje.tutorialPrilikaRijec ?? '') : ''}
    onRazumijem={tutorialRazumijem}
  />
{/if}
