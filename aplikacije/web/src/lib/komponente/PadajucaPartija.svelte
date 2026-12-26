<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import {
    generirajPocetnePoteze,
    odigrajSljedeciPotez,
    stvoriStanjeKolone,
    stvoriStanjePartije,
    type PotezPozadine,
    type StanjeKolonePozadine,
    type VrstaZavrsetka,
  } from '$lib/pozadinski-kaladont/simulator.js';
  import { odgodaSljedeceRijeciMs, trajanjePadanjaSekundi } from './padajuce-rijeci-tempo.js';
  import {
    nastaviSat,
    odgodaDokUlazSlobodanMs,
    odgodaNakonPauze,
    osvjeziSat,
    pauzirajSat,
    procijenjeniY,
    smijeSpawnati,
    stvoriSatKolone,
    trebaResetiratiKolonu,
    ulazSlobodan,
    type SatKolone,
  } from './padajuce-rijeci-raspored.js';

  interface PadajucaRijec {
    id: number;
    idPartije: number;
    rijec: string;
    pocetak: string;
    nastavak: string;
    velicinaFonta: number;
    debljinaFonta: number;
    rotacija: number;
    pomak: number;
    opacity: number;
    posebnaRijec: boolean;
    vrstaZavrsetka: VrstaZavrsetka;
    aktivna: boolean;
    odgodaSekundi: number;
    trajanjeSekundi: number;
    putanjaPx: number;
    spawnSatMs: number;
  }

  let {
    strana,
    brzinaPxPoSekundi,
    intervalMs,
    pauzirano = false,
    uskaZona = false,
    pocetnaOdgodaMs = 0,
  }: {
    strana: 'lijevo' | 'desno';
    brzinaPxPoSekundi: number;
    intervalMs: number;
    pauzirano?: boolean;
    uskaZona?: boolean;
    pocetnaOdgodaMs?: number;
  } = $props();

  const MAKS_VIDLJIVIH = 14;
  const POCETNIH_POTEZA = 7;

  function pocetniIdPartije(): number {
    return strana === 'lijevo' ? 1 : 2;
  }
  let preostaloDoPotezaMs = 0;

  let rijeci = $state<PadajucaRijec[]>([]);
  let generacijaKolone = $state(0);
  let zonaEl: HTMLDivElement | null = null;
  let kolona: StanjeKolonePozadine = stvoriStanjeKolone(1);
  let idPartije = 1;
  let idElementa = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let zakazanoZaSatMs = 0;
  let prviRaspored = true;
  let aktivan = false;
  let inicijalizirano = false;
  let putanjaPx = $state(1100);
  let vrijemeZadnjeRijeciSat = 0;
  let sat: SatKolone = stvoriSatKolone(0);
  let lokalnoPauzirano = false;

  function slucajni(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  function sadaZidni(): number {
    return typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  function izracunajPutanju(): number {
    const visinaZone = zonaEl?.clientHeight ?? 0;
    const visinaProzora = typeof window !== 'undefined' ? window.innerHeight : 0;
    const baza = Math.max(visinaZone, visinaProzora);
    return (baza > 0 ? baza : 800) + 120;
  }

  function opacityZaIndeks(
    indeksOdKraja: number,
    aktivna: boolean,
    vrstaZavrsetka: VrstaZavrsetka,
  ): number {
    if (vrstaZavrsetka === 'kaladont') return 0.78;
    if (vrstaZavrsetka === 'mrtva_rijec') return 0.62;
    if (aktivna) return 0.5;
    if (indeksOdKraja <= 2) return 0.3;
    return 0.2;
  }

  function vizualIzPoteza(
    potez: PotezPozadine,
    odgodaSekundi: number,
    indeksOdKraja: number,
    aktivna: boolean,
  ): PadajucaRijec {
    const baza = uskaZona ? slucajni(14, 20) : slucajni(15, 24);
    const zonaSirina = zonaEl?.clientWidth ?? (uskaZona ? 110 : 180);
    const kaladontStane = Math.max(18, Math.floor((zonaSirina - 8) / 4.1));
    const velicina =
      potez.vrstaZavrsetka === 'kaladont'
        ? Math.min(uskaZona ? 22 : 28, Math.max(kaladontStane, uskaZona ? 21 : 25))
        : baza;
    const putanja = putanjaPx;
    return {
      id: ++idElementa,
      idPartije: potez.idPartije,
      rijec: potez.rijec,
      pocetak: potez.pocetak,
      nastavak: potez.nastavak,
      velicinaFonta: velicina,
      debljinaFonta: Math.round(slucajni(400, 600) / 100) * 100,
      rotacija: slucajni(-3, 3),
      pomak: 0,
      opacity: opacityZaIndeks(indeksOdKraja, aktivna, potez.vrstaZavrsetka),
      posebnaRijec: potez.posebnaRijec,
      vrstaZavrsetka: potez.vrstaZavrsetka,
      aktivna,
      odgodaSekundi,
      trajanjeSekundi: trajanjePadanjaSekundi(putanja, brzinaPxPoSekundi),
      putanjaPx: putanja,
      spawnSatMs: osvjeziSat(sat, sadaZidni()) - Math.max(0, -odgodaSekundi) * 1000,
    };
  }

  function osvjeziOpacity(lista: PadajucaRijec[]): PadajucaRijec[] {
    const n = lista.length;
    return lista.map((rijec, i) => {
      const indeksOdKraja = n - 1 - i;
      const aktivna = indeksOdKraja === 0;
      return {
        ...rijec,
        aktivna,
        opacity: opacityZaIndeks(indeksOdKraja, aktivna, rijec.vrstaZavrsetka),
      };
    });
  }

  function ukloniRijec(id: number) {
    rijeci = osvjeziOpacity(rijeci.filter((r) => r.id !== id));
  }

  function ocistiTimere() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function zakaziSljedeci(odgodaMs: number) {
    if (!aktivan) return;
    ocistiTimere();
    preostaloDoPotezaMs = odgodaMs;
    zakazanoZaSatMs = osvjeziSat(sat, sadaZidni()) + odgodaMs;
    if (lokalnoPauzirano) return;
    timer = setTimeout(() => {
      timer = null;
      if (!aktivan || lokalnoPauzirano) return;
      dodajPotez();
    }, odgodaMs);
  }

  function zakaziNakonRazmaka(najmanjeMs = 0) {
    if (!aktivan || lokalnoPauzirano) return;
    const satMs = osvjeziSat(sat, sadaZidni());
    const proteklo = satMs - vrijemeZadnjeRijeciSat;
    const odgoda = Math.max(odgodaSljedeceRijeciMs(proteklo, intervalMs), najmanjeMs);
    const dodatak = prviRaspored ? pocetnaOdgodaMs : 0;
    prviRaspored = false;
    zakaziSljedeci(odgoda + dodatak);
  }

  function zapocniNovuPartiju(sPauzom: boolean) {
    idPartije += 2;
    kolona.stanjePartije = stvoriStanjePartije(idPartije);
    zakaziSljedeci(sPauzom ? intervalMs * (1.5 + Math.random() * 0.5) : intervalMs);
  }

  function polozajiRijeci(): number[] {
    const satMs = osvjeziSat(sat, sadaZidni());
    return rijeci.map((rijec) => procijenjeniY(satMs - rijec.spawnSatMs, brzinaPxPoSekundi));
  }

  function ulazJeSlobodan(): boolean {
    return ulazSlobodan(polozajiRijeci());
  }

  function dodajPotez() {
    if (!aktivan || lokalnoPauzirano) return;

    const satMs = osvjeziSat(sat, sadaZidni());
    if (!smijeSpawnati(satMs, vrijemeZadnjeRijeciSat, intervalMs)) {
      zakaziSljedeci(intervalMs);
      return;
    }
    if (!ulazJeSlobodan()) {
      zakaziSljedeci(odgodaDokUlazSlobodanMs(polozajiRijeci(), brzinaPxPoSekundi));
      return;
    }

    if (kolona.stanjePartije.zavrsena) {
      zapocniNovuPartiju(true);
      return;
    }

    const potez = odigrajSljedeciPotez(kolona.stanjePartije, { kolona });
    if (!potez) {
      zapocniNovuPartiju(false);
      return;
    }

    putanjaPx = izracunajPutanju();
    const vizual = vizualIzPoteza(potez, 0, 0, true);
    vrijemeZadnjeRijeciSat = osvjeziSat(sat, sadaZidni());
    rijeci = osvjeziOpacity([...rijeci, vizual].slice(-MAKS_VIDLJIVIH));

    if (potez.zavrsavaPartiju) {
      zapocniNovuPartiju(true);
      return;
    }

    zakaziNakonRazmaka();
  }

  function ocistiStareRijeci() {
    rijeci = [];
    generacijaKolone += 1;
  }

  function inicijaliziraj() {
    putanjaPx = izracunajPutanju();
    idPartije = pocetniIdPartije();
    kolona = stvoriStanjeKolone(idPartije);
    const { stanje: novoStanje, kolona: novaKolona, potezi } = generirajPocetnePoteze(
      POCETNIH_POTEZA,
      { kolona },
      idPartije,
    );
    kolona = novaKolona;
    idPartije = novoStanje.idPartije;

    const trajanje = trajanjePadanjaSekundi(putanjaPx, brzinaPxPoSekundi);
    const razmakSekundi = intervalMs / 1000;
    const vizuali: PadajucaRijec[] = [];
    for (let i = 0; i < potezi.length; i += 1) {
      const starost = potezi.length - 1 - i;
      const odgoda = -starost * razmakSekundi;
      if (Math.abs(odgoda) >= trajanje) continue;
      vizuali.push(vizualIzPoteza(potezi[i]!, odgoda, starost, starost === 0));
    }
    rijeci = osvjeziOpacity(vizuali);
    vrijemeZadnjeRijeciSat = osvjeziSat(sat, sadaZidni());

    if (kolona.stanjePartije.zavrsena) {
      zapocniNovuPartiju(true);
    } else {
      zakaziNakonRazmaka(pocetnaOdgodaMs);
    }
  }

  function pauzirajKolonu() {
    if (lokalnoPauzirano) return;
    lokalnoPauzirano = true;
    const satMs = osvjeziSat(sat, sadaZidni());
    pauzirajSat(sat, sadaZidni());
    preostaloDoPotezaMs = Math.max(0, zakazanoZaSatMs - satMs);
    ocistiTimere();
    zonaEl?.classList.add('zona--pauza');
  }

  function nastaviKolonu() {
    if (!lokalnoPauzirano) return;
    const trajanjePauzeMs = nastaviSat(sat, sadaZidni());
    lokalnoPauzirano = false;
    zonaEl?.classList.remove('zona--pauza');
    if (!aktivan) return;
    if (trebaResetiratiKolonu(trajanjePauzeMs)) {
      ocistiStareRijeci();
      inicijaliziraj();
      return;
    }
    zakaziSljedeci(odgodaNakonPauze(preostaloDoPotezaMs, intervalMs));
  }

  function naVidljivost() {
    if (typeof document === 'undefined') return;
    if (document.hidden) pauzirajKolonu();
    else nastaviKolonu();
  }

  onMount(() => {
    if (inicijalizirano) return;
    inicijalizirano = true;
    aktivan = true;
    preostaloDoPotezaMs = intervalMs;
    sat = stvoriSatKolone(sadaZidni());
    inicijaliziraj();

    document.addEventListener('visibilitychange', naVidljivost);
    window.addEventListener('pagehide', pauzirajKolonu);
    window.addEventListener('pageshow', naVidljivost);
    naVidljivost();

    const naResize = () => {
      const nova = izracunajPutanju();
      const smanjena = nova + 1 < putanjaPx;
      putanjaPx = nova;
      if (smanjena && rijeci.length > 0) zakaziNakonRazmaka(intervalMs);
    };
    window.addEventListener('resize', naResize);
    const observer =
      typeof ResizeObserver !== 'undefined' && zonaEl
        ? new ResizeObserver(() => {
            const nova = izracunajPutanju();
            const smanjena = nova + 1 < putanjaPx;
            putanjaPx = nova;
            if (smanjena && rijeci.length > 0) zakaziNakonRazmaka(intervalMs);
          })
        : null;
    if (observer && zonaEl) observer.observe(zonaEl);

    return () => {
      aktivan = false;
      document.removeEventListener('visibilitychange', naVidljivost);
      window.removeEventListener('pagehide', pauzirajKolonu);
      window.removeEventListener('pageshow', naVidljivost);
      window.removeEventListener('resize', naResize);
      observer?.disconnect();
      ocistiTimere();
    };
  });

  onDestroy(() => {
    aktivan = false;
    ocistiTimere();
  });
</script>

<div
  class="zona"
  class:zona--lijevo={strana === 'lijevo'}
  class:zona--desno={strana === 'desno'}
  class:zona--pauza={pauzirano}
  bind:this={zonaEl}
  data-testid={`padajuca-partija-${strana}`}
  data-generacija={generacijaKolone}
>
  {#key generacijaKolone}
    {#each rijeci as rijec, indeks (rijec.id)}
      {@const prethodna = indeks > 0 ? rijeci[indeks - 1] : null}
      <span class="rijec-sidro">
        <span
          class="rijec"
          class:rijec--kaladont={rijec.vrstaZavrsetka === 'kaladont'}
          class:rijec--mrtva={rijec.vrstaZavrsetka === 'mrtva_rijec'}
          class:rijec--aktivna={rijec.aktivna}
          style={`--velicina:${rijec.velicinaFonta}px;--debljina:${rijec.debljinaFonta};--rotacija:${rijec.rotacija}deg;--odgoda:${rijec.odgodaSekundi}s;--trajanje:${rijec.trajanjeSekundi}s;--putanja:${rijec.putanjaPx}px;--njihanje:${2.8 + (rijec.id % 5) * 0.35}s;--neprozirnost:${rijec.opacity};`}
          onanimationend={(e) => {
            if (e.animationName.includes('padanje-partije')) ukloniRijec(rijec.id);
          }}
        >
          <span class="rijec-njihanje">
            {#if rijec.vrstaZavrsetka === 'kaladont'}
              {rijec.rijec}
            {:else}
              <span
                class="grafem grafem--pocetak"
                class:grafem--povezan={
                  rijec.vrstaZavrsetka !== 'mrtva_rijec' &&
                  prethodna !== null &&
                  prethodna.idPartije === rijec.idPartije &&
                  prethodna.nastavak === rijec.pocetak
                }
                >{rijec.pocetak}</span
              ><span class="grafem grafem--sredina">{rijec.rijec.slice(rijec.pocetak.length)}</span>
            {/if}
          </span>
        </span>
      </span>
    {/each}
  {/key}
</div>

<style>
  .zona {
    position: absolute;
    top: 0;
    bottom: 0;
    width: max(0px, calc((100% - var(--sirina-grida, 980px)) / 2 - 56px));
    overflow: hidden;
    pointer-events: none;
    z-index: 0;
    container-type: inline-size;
    mask-image: linear-gradient(to bottom, transparent 0%, #000 6%, #000 94%, transparent 100%);
  }

  .zona--lijevo {
    left: 28px;
  }

  .zona--desno {
    right: 28px;
  }

  .zona--pauza .rijec,
  .zona--pauza .rijec-njihanje {
    animation-play-state: paused;
  }

  .rijec-sidro {
    position: absolute;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
    white-space: nowrap;
  }

  .rijec {
    display: block;
    position: relative;
    font-family: var(--font-naslov);
    font-size: var(--velicina);
    font-weight: var(--debljina);
    white-space: nowrap;
    will-change: transform, opacity;
    opacity: var(--neprozirnost);
    color: var(--boja-tekst-sekundarni);
    animation: padanje-partije var(--trajanje) linear var(--odgoda) forwards;
    transform: translate3d(0, -40px, 0) rotate(var(--rotacija));
  }

  .rijec-njihanje {
    display: inline-block;
    transform-origin: center center;
    animation: njihanje-rijeci var(--njihanje) ease-in-out infinite alternate;
  }

  .grafem--povezan {
    color: color-mix(in srgb, var(--boja-isticanje-tekst) 70%, var(--boja-mint) 30%);
  }

  .rijec--mrtva,
  .rijec--kaladont {
    color: var(--boja-pozadina-zavrsetak);
  }

  .rijec--mrtva .grafem--pocetak,
  .rijec--mrtva .grafem--sredina {
    color: inherit;
  }

  .rijec--kaladont {
    font-size: min(var(--velicina), 22cqi);
  }

  .rijec--kaladont .rijec-njihanje {
    animation:
      njihanje-rijeci var(--njihanje) ease-in-out infinite alternate,
      kaladont-puls 2.4s ease-in-out infinite;
  }

  :global(html[data-tema='svijetla']) .rijec {
    color: color-mix(in srgb, var(--boja-tekst-sekundarni) 88%, transparent);
  }

  :global(html[data-tema='svijetla']) .grafem--povezan {
    color: color-mix(in srgb, var(--boja-isticanje-tekst) 75%, var(--boja-mint) 25%);
  }

  :global(html[data-tema='svijetla']) .rijec--mrtva,
  :global(html[data-tema='svijetla']) .rijec--kaladont {
    color: var(--boja-pozadina-zavrsetak);
  }

  @keyframes padanje-partije {
    0% {
      transform: translate3d(0, -40px, 0) rotate(var(--rotacija));
    }
    100% {
      transform: translate3d(0, var(--putanja), 0) rotate(calc(var(--rotacija) * -1));
    }
  }

  @keyframes njihanje-rijeci {
    0% {
      transform: translateX(-3px) rotate(-2deg);
    }
    100% {
      transform: translateX(3px) rotate(2deg);
    }
  }

  @keyframes kaladont-puls {
    0%,
    100% {
      transform: scale(1);
      filter: drop-shadow(0 0 0 transparent);
    }
    50% {
      transform: scale(1.06);
      filter: drop-shadow(0 0 6px color-mix(in srgb, var(--boja-pozadina-zavrsetak) 55%, transparent));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .rijec,
    .rijec-njihanje,
    .rijec--kaladont .rijec-njihanje {
      animation: none !important;
    }

    .rijec {
      opacity: 0;
      transform: translate3d(0, var(--putanja), 0);
    }
  }
</style>
