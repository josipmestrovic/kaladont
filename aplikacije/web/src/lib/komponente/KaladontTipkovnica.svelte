<script lang="ts">
  import { Delete } from 'lucide-svelte';
  import { onDestroy } from 'svelte';
  import IkonaPosalji from './IkonaPosalji.svelte';
  import {
    REDOVI_SLOVA,
    istekaoPregled,
    makniPregledPointera,
    pokaziPregled,
    profilTipkovnice,
    praznoStanjePregleda,
    rubTipke,
    smijePrimijenitiGestu,
    zapamtiAktivacijuPointera,
    clickJeDuplikatPointera,
    type AktivacijePointera,
    type RubTipke,
    type StanjePregleda,
  } from '$lib/kaladont-tipkovnica.js';

  let {
    mozeUrediti,
    mozePoslati,
    turnToken,
    niski = false,
    xVidljiv,
    mozePredati,
    nizBezGreske,
    onZnak,
    onBackspace,
    onPosalji,
    onPredaj,
  }: {
    mozeUrediti: boolean;
    mozePoslati: boolean;
    turnToken: string | null;
    niski?: boolean;
    xVidljiv: boolean;
    mozePredati: boolean;
    nizBezGreske: number;
    onZnak: (znak: string, turnTokenGesta: string) => void;
    onBackspace: (turnTokenGesta: string) => void;
    onPosalji: () => void;
    onPredaj: () => void;
  } = $props();

  const profil = $derived(profilTipkovnice(niski));
  const brojVatri = $derived(nizBezGreske >= 20 ? 3 : nizBezGreske >= 10 ? 2 : 1);

  let pregled = $state<StanjePregleda>(praznoStanjePregleda());
  type Gesta = {
    pointerId: number;
    tipkaId: string;
    turnToken: string | null;
    generacija: number;
  };
  let geste: Gesta[] = [];
  let aktivacijePointera: AktivacijePointera = {};
  const tajmeri: Record<string, ReturnType<typeof setTimeout>> = {};

  function kljucTajmera(pointerId: number, generacija: number): string {
    return `${pointerId}:${generacija}`;
  }

  function ocistiTajmer(pointerId: number, generacija: number) {
    const kljuc = kljucTajmera(pointerId, generacija);
    const tajmer = tajmeri[kljuc];
    if (tajmer) clearTimeout(tajmer);
    delete tajmeri[kljuc];
  }

  function zakaziSkrivanje(pointerId: number, generacija: number) {
    ocistiTajmer(pointerId, generacija);
    tajmeri[kljucTajmera(pointerId, generacija)] = setTimeout(() => {
      delete tajmeri[kljucTajmera(pointerId, generacija)];
      pregled = istekaoPregled(pregled, pointerId, generacija);
    }, 100);
  }

  function znakPregleda(tipkaId: string): string | null {
    return pregled.zapisi.find((zapis) => zapis.tipkaId === tipkaId)?.znak ?? null;
  }

  function onPointerDownAkcija(event: PointerEvent, tipkaId: string, dopusteno: boolean) {
    if (event.button !== 0 || !dopusteno) return;
    event.preventDefault();
    const cilj = event.currentTarget;
    if (cilj instanceof HTMLElement) {
      try {
        cilj.setPointerCapture(event.pointerId);
      } catch {
        // Pokazivač je već uhvaćen.
      }
    }
    geste = [
      ...geste.filter((gesta) => gesta.pointerId !== event.pointerId),
      { pointerId: event.pointerId, tipkaId, turnToken, generacija: -1 },
    ];
  }

  /** Dijalog se otvara nakon clicka, inače isti klik odmah pogodi overlay i zatvori ga. */
  function predajNakonKlika() {
    setTimeout(() => onPredaj(), 0);
  }

  function onPointerDown(event: PointerEvent, tipkaId: string, znak: string, dopusteno: boolean) {
    if (event.button !== 0 || !dopusteno) return;
    event.preventDefault();
    const rezultat = pokaziPregled(pregled, {
      pointerId: event.pointerId,
      tipkaId,
      znak,
      dopusteno: true,
    });
    if (rezultat.generacija == null) return;
    pregled = rezultat.stanje;
    geste = [
      ...geste.filter((gesta) => gesta.pointerId !== event.pointerId),
      { pointerId: event.pointerId, tipkaId, turnToken, generacija: rezultat.generacija },
    ];
  }

  function otkaziPointer(pointerId: number) {
    const gesta = geste.find((stavka) => stavka.pointerId === pointerId);
    if (gesta) ocistiTajmer(pointerId, gesta.generacija);
    geste = geste.filter((stavka) => stavka.pointerId !== pointerId);
    pregled = makniPregledPointera(pregled, pointerId);
  }

  function onPointerUp(
    event: PointerEvent,
    tipkaId: string,
    dopusteno: boolean,
    aktiviraj: (turnTokenGesta: string) => void,
  ) {
    const gesta = geste.find(
      (stavka) => stavka.pointerId === event.pointerId && stavka.tipkaId === tipkaId,
    );
    if (!gesta) return;
    geste = geste.filter((stavka) => stavka.pointerId !== event.pointerId);
    aktivacijePointera = zapamtiAktivacijuPointera(aktivacijePointera, tipkaId, performance.now());
    if (!dopusteno || !smijePrimijenitiGestu(gesta.turnToken, turnToken) || !gesta.turnToken) {
      ocistiTajmer(event.pointerId, gesta.generacija);
      pregled = makniPregledPointera(pregled, event.pointerId);
      return;
    }
    aktiviraj(gesta.turnToken);
    zakaziSkrivanje(event.pointerId, gesta.generacija);
  }

  function onPointerOut(event: PointerEvent) {
    if (!geste.some((gesta) => gesta.pointerId === event.pointerId)) return;
    otkaziPointer(event.pointerId);
  }

  function onClickBezPointera(tipkaId: string, aktiviraj: () => void) {
    if (clickJeDuplikatPointera(aktivacijePointera, tipkaId, performance.now())) return;
    aktiviraj();
  }

  function kratkiPregled(tipkaId: string, znak: string) {
    const rezultat = pokaziPregled(pregled, {
      pointerId: -1,
      tipkaId,
      znak,
      dopusteno: true,
    });
    if (rezultat.generacija == null) return;
    pregled = rezultat.stanje;
    zakaziSkrivanje(-1, rezultat.generacija);
  }

  function rubSlova(indeks: number, duljina: number, zadnjiRed: boolean): RubTipke {
    if (zadnjiRed) return indeks === 0 ? 'lijevo' : 'sredina';
    return rubTipke(indeks, duljina);
  }

  function oznaka(slovo: string): string {
    return slovo.toLocaleUpperCase('hr-HR');
  }

  onDestroy(() => {
    for (const tajmer of Object.values(tajmeri)) clearTimeout(tajmer);
  });
</script>

<div
  class="kaladont-tipkovnica"
  class:niski
  data-testid="kaladont-tipkovnica"
  style:--kk-tipka="{profil.visinaTipke}px"
  style:--kk-akcija="{profil.visinaAkcije}px"
  style:--kk-oznaka="{profil.velicinaOznake}px"
>
  <div class="slova">
    {#each REDOVI_SLOVA as red, indeksReda (indeksReda)}
      <div class="red">
        {#each red as slovo, indeks (slovo)}
          {@const tipkaId = `slovo-${slovo}`}
          {@const uvecano = znakPregleda(tipkaId)}
          <button
            type="button"
            class="tipka"
            data-testid="tipka-slovo"
            data-slovo={slovo}
            data-rub={rubSlova(indeks, red.length, indeksReda === 2)}
            aria-label={oznaka(slovo)}
            disabled={!mozeUrediti}
            onpointerdown={(event) => onPointerDown(event, tipkaId, oznaka(slovo), mozeUrediti)}
            onpointerup={(event) =>
              onPointerUp(event, tipkaId, mozeUrediti, (token) => onZnak(slovo, token))}
            onpointercancel={(event) => otkaziPointer(event.pointerId)}
            onpointerleave={(event) => onPointerOut(event)}
            onclick={() =>
              onClickBezPointera(tipkaId, () => {
                if (!mozeUrediti || !turnToken) return;
                kratkiPregled(tipkaId, oznaka(slovo));
                onZnak(slovo, turnToken);
              })}
          >
            {oznaka(slovo)}
            {#if uvecano}
              <span class="pregled" aria-hidden="true">{uvecano}</span>
            {/if}
          </button>
        {/each}
        {#if indeksReda === 2}
          {@const uvecano = znakPregleda('backspace')}
          <button
            type="button"
            class="tipka backspace"
            data-testid="tipka-backspace"
            data-rub="desno"
            aria-label="Obriši znak"
            disabled={!mozeUrediti}
            onpointerdown={(event) => onPointerDown(event, 'backspace', '⌫', mozeUrediti)}
            onpointerup={(event) =>
              onPointerUp(event, 'backspace', mozeUrediti, (token) => onBackspace(token))}
            onpointercancel={(event) => otkaziPointer(event.pointerId)}
            onpointerleave={(event) => onPointerOut(event)}
            onclick={() =>
              onClickBezPointera('backspace', () => {
                if (!mozeUrediti || !turnToken) return;
                kratkiPregled('backspace', '⌫');
                onBackspace(turnToken);
              })}
          >
            <Delete class="backspace-ikona" size={22} strokeWidth={2.25} aria-hidden="true" />
            {#if uvecano}
              <span class="pregled" aria-hidden="true">{uvecano}</span>
            {/if}
          </button>
        {/if}
      </div>
    {/each}
  </div>
  <div class="red-akcija" data-testid="red-akcija">
    {#if xVidljiv}
      <button
        type="button"
        class="predaja"
        data-testid="tipka-predaja"
        aria-label="Ne znam"
        disabled={!mozePredati}
        onpointerdown={(event) => onPointerDownAkcija(event, 'predaja', mozePredati)}
        onpointerup={(event) => onPointerUp(event, 'predaja', mozePredati, () => predajNakonKlika())}
        onpointercancel={(event) => otkaziPointer(event.pointerId)}
        onclick={() =>
          onClickBezPointera('predaja', () => {
            if (!mozePredati || !turnToken) return;
            predajNakonKlika();
          })}
      >
        <img src="/ikone/predaja-x.webp" alt="" draggable="false" />
      </button>
    {/if}
    <button
      type="button"
      class="enter"
      data-testid="tipka-enter"
      aria-label="Pošalji"
      disabled={!mozePoslati}
      onpointerdown={(event) => onPointerDownAkcija(event, 'enter', mozePoslati)}
      onpointerup={(event) => onPointerUp(event, 'enter', mozePoslati, () => onPosalji())}
      onpointercancel={(event) => otkaziPointer(event.pointerId)}
      onclick={() =>
        onClickBezPointera('enter', () => {
          if (!mozePoslati || !turnToken) return;
          onPosalji();
        })}
    >
      <span class="enter-sadrzaj">
        <IkonaPosalji varijanta="desktop" {nizBezGreske} />
        {#if nizBezGreske > 0}
          <span class="enter-streak" aria-hidden="true">
            <span class="enter-vatre">
              {#each Array(brojVatri) as _, indeks (indeks)}
                <img src="/ikone/19-vatra.webp" alt="" draggable="false" />
              {/each}
            </span>
            <strong>{nizBezGreske}</strong>
          </span>
        {/if}
      </span>
    </button>
  </div>
</div>

<style>
  .kaladont-tipkovnica {
    box-sizing: border-box;
    width: 100%;
    padding: 6px 4px 0;
    border-radius: 12px 12px 0 0;
    background: var(--boja-povrsina-3);
    overflow: visible;
  }

  .kaladont-tipkovnica.niski {
    padding-top: 2px;
    padding-bottom: 2px;
  }

  .slova {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .red {
    display: flex;
    justify-content: center;
    gap: 2px;
    min-width: 0;
  }

  .tipka,
  .enter,
  .predaja {
    position: relative;
    box-sizing: border-box;
    margin: 0;
    border: 0;
    border-radius: 8px;
    font-family: var(--font-naslov);
    font-weight: 700;
    line-height: 1;
    cursor: pointer;
  }

  .tipka {
    flex: 0 0 auto;
    width: calc((100% - 20px) / 11);
    height: var(--kk-tipka);
    background: var(--boja-krem);
    color: var(--boja-plocica-tekst);
    font-size: var(--kk-oznaka);
  }

  .backspace {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: calc(2 * ((100% - 20px) / 11) + 2px);
    padding: 0;
  }

  .backspace :global(.backspace-ikona) {
    display: block;
    flex: 0 0 auto;
  }

  .red-akcija {
    display: flex;
    align-items: stretch;
    gap: 0;
    box-sizing: border-box;
    width: calc(100% + 8px);
    height: calc(56px + env(safe-area-inset-bottom, 0px));
    margin: 6px -4px 0;
    padding-bottom: env(safe-area-inset-bottom, 0px);
  }

  .enter,
  .predaja {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    padding: 0;
    border-radius: 0;
  }

  .enter {
    flex: 1 1 auto;
    min-width: 0;
    background: var(--boja-mint);
    color: var(--boja-tekst);
  }

  .predaja {
    flex: 0 0 56px;
    width: 56px;
    background: var(--boja-poraz-pozadina);
  }

  .enter-sadrzaj {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-width: 0;
    max-width: 100%;
    pointer-events: none;
  }

  .enter-sadrzaj :global(.ikona-posalji--desktop) {
    width: 8rem;
    max-width: 100%;
    height: 39px;
  }

  .enter-streak {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--boja-tekst);
    font-family: var(--font-naslov);
    font-size: 18px;
    line-height: 1;
  }

  .enter-vatre {
    display: inline-flex;
    align-items: center;
  }

  .enter-vatre img,
  .predaja img {
    width: auto;
    height: 22px;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
  }

  .predaja img {
    height: 70%;
  }

  .tipka:active:not(:disabled) {
    background: var(--boja-zuta-krema);
  }

  .enter:active:not(:disabled) {
    filter: brightness(1.12);
  }

  .predaja:active:not(:disabled) {
    filter: brightness(1.12);
  }

  .tipka:disabled,
  .enter:disabled,
  .predaja:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .pregled {
    position: absolute;
    z-index: 2;
    bottom: calc(100% + 4px);
    left: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 46px;
    margin: 0 0 0 -22px;
    border-radius: 8px;
    background: var(--boja-krem);
    color: var(--boja-plocica-tekst);
    font-size: 31px;
    pointer-events: none;
  }

  .tipka[data-rub='lijevo'] .pregled {
    left: 0;
    margin-left: 0;
  }

  .tipka[data-rub='desno'] .pregled {
    right: 0;
    left: auto;
    margin-left: 0;
  }
</style>
