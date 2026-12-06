<script lang="ts">
  import {
    imeKontekstVrijedi,
    izdvojiNastavakIzVrijednostiUnosa,
    izracunajRestoreSelekciju,
    jeImePotvrdaEnter,
    jeLegitimniTipkovnickiZnak,
    odlukaBeforeInputNakonOdbaceneIme,
    odlukaKeydownZaImeSubmitZastavice,
    odlukaKeyupZaImeEnter,
    odlukaPouzdanogGestaZaImeReset,
    odlukaSlanjaNakonIme,
    odlukaUlazaNakonImeSesije,
    odlukaZastitePrefiksaPriUnosu,
    normalizirajNastavak,
    prihvatiIzmjenuNastavka,
    primijeniUredivanjeNastavka,
    smijeZapocetiIme,
    type ImeKontekst,
    type ImeResidual,
  } from '$lib/mobilni-unos-vrijednost.js';
  import CekanjeReda from './CekanjeReda.svelte';
  import IkonaPosalji from './IkonaPosalji.svelte';
  import KaladontTipkovnica from './KaladontTipkovnica.svelte';
  import { profilTipkovnice } from '$lib/kaladont-tipkovnica.js';
  import type { StatusMobilnogUnosa } from '$lib/mobilni-gameplay.js';

  /** Stalni mobilni unos riječi (#222 C02/C03). */
  let {
    inputEl = $bindable<HTMLInputElement | null>(null),
    nastavak,
    prefiks,
    maxlength,
    ariaLabel,
    status,
    siv,
    niski = false,
    mozeUrediti,
    mozePoslati,
    xVidljiv,
    mozePredati,
    slanjeUTijeku,
    nizBezGreske,
    ariaInvalid,
    ariaDescribedBy,
    partijaId,
    turnToken,
    onNastavak,
    onPosalji,
    onPredaj,
    onFokus = () => {},
    onGubitakFokusa = () => {},
  }: {
    inputEl?: HTMLInputElement | null;
    nastavak: string;
    prefiks: string;
    maxlength: number;
    ariaLabel: string;
    status: StatusMobilnogUnosa;
    siv: boolean;
    niski?: boolean;
    mozeUrediti: boolean;
    mozePoslati: boolean;
    xVidljiv: boolean;
    mozePredati: boolean;
    slanjeUTijeku: boolean;
    nizBezGreske: number;
    ariaInvalid: boolean;
    ariaDescribedBy?: string | undefined;
    partijaId: string | null;
    turnToken: string | null;
    onNastavak: (v: string) => void;
    onPosalji: () => void;
    onPredaj: () => void;
    onFokus?: (event: FocusEvent) => void;
    onGubitakFokusa?: (event: FocusEvent) => void;
  } = $props();

  const prefiksUnosa = $derived(normalizirajNastavak(prefiks));
  const profil = $derived(profilTipkovnice(niski));
  let lokalniNastavak = $state('');
  let logickaSelekcija = $state<{ start: number; end: number } | null>(null);
  let cekaRoditelja = false;

  $effect(() => {
    const roditelj = nastavak;
    if (cekaRoditelja) {
      if (roditelj === lokalniNastavak) cekaRoditelja = false;
      return;
    }
    if (roditelj === lokalniNastavak) return;
    lokalniNastavak = roditelj;
    const kraj = prefiksUnosa.length + roditelj.length;
    logickaSelekcija = { start: kraj, end: kraj };
  });

  function zapamtiLokalniNastavak(vrijednost: string) {
    if (vrijednost === lokalniNastavak && vrijednost === nastavak) return;
    cekaRoditelja = vrijednost !== nastavak;
    lokalniNastavak = vrijednost;
  }

  let logickaSvjeza = false;

  function trenutnaSelekcija(): { start: number; end: number } {
    const puna = prefiksUnosa.length + lokalniNastavak.length;
    const el = inputEl;
    if (
      !logickaSvjeza &&
      el &&
      typeof document !== 'undefined' &&
      document.activeElement === el &&
      el.selectionStart != null
    ) {
      return { start: el.selectionStart, end: el.selectionEnd ?? el.selectionStart };
    }
    return logickaSelekcija ?? { start: puna, end: puna };
  }

  let imeKontekst = $state<ImeKontekst | null>(null);
  let odbaciRep = $state(false);
  let residual = $state<ImeResidual | null>(null);
  let blokirajSljedeciSubmit = $state(false);
  /** Živi samo dok traje isti fizički Enter pritisak (keydown → keyup / non-compose input). */
  let zadnjiEnterBioImePotvrda = $state(false);
  let kontekstPrijeUnosa:
    | {
        prethodnaVrijednost: string;
        selectionStart: number | null;
        selectionEnd: number | null;
        diraPrefiks: boolean;
        zamjenjujeCijeluVrijednost: boolean;
      }
    | null = null;

  function zadrziFokus(event: PointerEvent) {
    event.preventDefault();
  }

  function skiniImeZastitePouzdaniGestom() {
    const odluka = odlukaPouzdanogGestaZaImeReset({
      odbaciRep,
      blokirajSljedeciSubmit,
      zadnjiEnterBioImePotvrda,
    });
    if (odluka.skiniOdbacivanje) {
      odbaciRep = false;
      residual = null;
    }
    if (odluka.skiniBlokaduSubmit) blokirajSljedeciSubmit = false;
    if (odluka.skiniImeEnter) zadnjiEnterBioImePotvrda = false;
  }

  function vratiSelekciju(
    el: HTMLInputElement,
    staraVrijednost: string,
    novaVrijednost: string,
    selectionStart: number | null,
    selectionEnd: number | null,
  ) {
    const selekcija = izracunajRestoreSelekciju({
      staraVrijednost,
      novaVrijednost,
      selectionStart,
      selectionEnd,
    });
    el.setSelectionRange(selekcija.start, selekcija.end);
  }

  function primijeniKandidat(
    el: HTMLInputElement,
    kandidat: string,
    imeUTijeku = false,
    kontekst = kontekstPrijeUnosa,
  ) {
    const razdvojeno = izdvojiNastavakIzVrijednostiUnosa({
      prefiks: prefiksUnosa,
      prethodniNastavak: nastavak,
      prethodnaVrijednost:
        kontekst?.prethodnaVrijednost ?? `${prefiksUnosa}${nastavak}`,
      kandidat,
      selectionStart: kontekst?.selectionStart ?? el.selectionStart,
      selectionEnd: kontekst?.selectionEnd ?? el.selectionEnd,
      diraPrefiks: kontekst?.diraPrefiks ?? false,
      zamjenjujeCijeluVrijednost: kontekst?.zamjenjujeCijeluVrijednost ?? false,
    });
    const prihvaceno = prihvatiIzmjenuNastavka({
      mozeUrediti,
      kandidat: razdvojeno.nastavak,
      maxlength,
      imeUTijeku,
    });
    const startInputa = el.selectionStart ?? kandidat.length;
    const endInputa = el.selectionEnd ?? startInputa;
    const start = startInputa + razdvojeno.pomakSelekcije;
    const end = endInputa + razdvojeno.pomakSelekcije;

    if (prihvaceno === null) {
      const vrijednost = `${prefiksUnosa}${lokalniNastavak}`;
      el.value = vrijednost;
      vratiSelekciju(el, kandidat, vrijednost, start, end);
      return;
    }

    zapamtiLokalniNastavak(prihvaceno);
    logickaSelekcija = {
      start: Math.max(0, start),
      end: Math.max(0, end),
    };
    onNastavak(prihvaceno);
    const vrijednost = `${prefiksUnosa}${prihvaceno}`;
    if (vrijednost !== kandidat) {
      el.value = vrijednost;
      vratiSelekciju(el, kandidat, vrijednost, start, end);
    }
  }

  function pokusajPoslati(izricitaAktivacijaGumba: boolean) {
    const odluka = odlukaSlanjaNakonIme({
      mozePoslati,
      imeUTijeku: Boolean(imeKontekst),
      blokirajSljedeciSubmit,
      zadnjiEnterBioImePotvrda,
      izricitaAktivacijaGumba,
    });
    if (odluka.potrosiBlokadu) blokirajSljedeciSubmit = false;
    if (odluka.potrosiImeEnter) zadnjiEnterBioImePotvrda = false;
    if (odluka.posalji) onPosalji();
  }

  function naBeforeInput(event: InputEvent) {
    const odluka = odlukaBeforeInputNakonOdbaceneIme({
      mozeUrediti,
      cancelable: event.cancelable,
    });
    if (odluka.preventDefault) {
      kontekstPrijeUnosa = null;
      event.preventDefault();
      return;
    }

    const el = event.currentTarget;
    if (!(el instanceof HTMLInputElement) || !prefiksUnosa) {
      kontekstPrijeUnosa = null;
      return;
    }

    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    const zastita = odlukaZastitePrefiksaPriUnosu({
      prefiks: prefiksUnosa,
      vrijednost: el.value,
      selectionStart: start,
      selectionEnd: end,
      inputType: event.inputType,
      cancelable: event.cancelable,
    });
    if (zastita.preventDefault) {
      kontekstPrijeUnosa = null;
      event.preventDefault();
      el.setSelectionRange(
        Math.max(start, prefiksUnosa.length),
        Math.max(end, prefiksUnosa.length),
      );
      return;
    }
    kontekstPrijeUnosa = {
      prethodnaVrijednost: el.value,
      selectionStart: start,
      selectionEnd: end,
      diraPrefiks: zastita.diraPrefiks,
      zamjenjujeCijeluVrijednost: zastita.zamjenjujeCijeluVrijednost,
    };
  }

  function naPointerDownInput() {
    skiniImeZastitePouzdaniGestom();
  }

  function naPointerUpInput(event: PointerEvent) {
    const el = event.currentTarget;
    if (!(el instanceof HTMLInputElement) || !prefiksUnosa) return;

    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    if (start === end && start < prefiksUnosa.length) {
      el.setSelectionRange(prefiksUnosa.length, prefiksUnosa.length);
    }
  }

  function naKeyDown(event: KeyboardEvent) {
    if (
      jeImePotvrdaEnter({
        isComposing: event.isComposing,
        key: event.key,
        keyCode: event.keyCode,
      })
    ) {
      zadnjiEnterBioImePotvrda = true;
      return;
    }
    const submitZastavice = odlukaKeydownZaImeSubmitZastavice({
      key: event.key,
      isComposing: event.isComposing,
      repeat: event.repeat,
      blokirajSljedeciSubmit,
      zadnjiEnterBioImePotvrda,
    });
    if (submitZastavice.skiniBlokaduSubmit) blokirajSljedeciSubmit = false;
    if (submitZastavice.skiniImeEnter) zadnjiEnterBioImePotvrda = false;
    if (
      jeLegitimniTipkovnickiZnak({
        key: event.key,
        isComposing: event.isComposing,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
      })
    ) {
      skiniImeZastitePouzdaniGestom();
    }
  }

  function naKeyUp(event: KeyboardEvent) {
    const odluka = odlukaKeyupZaImeEnter({
      key: event.key,
      zadnjiEnterBioImePotvrda,
    });
    if (odluka.skiniImeEnter) zadnjiEnterBioImePotvrda = false;
  }

  function naInput(event: Event) {
    const el = event.currentTarget;
    if (!(el instanceof HTMLInputElement)) return;
    const isComposing = event instanceof InputEvent ? event.isComposing : false;
    if (isComposing) return;
    const kontekst = kontekstPrijeUnosa;
    kontekstPrijeUnosa = null;
    const inputType = event instanceof InputEvent ? event.inputType : null;
    const odluka = odlukaUlazaNakonImeSesije({
      imeUTijeku: Boolean(imeKontekst),
      odbaciRep,
      mozeUrediti,
      kandidat: el.value,
      residual,
      inputType,
      isComposing: false,
    });
    odbaciRep = odluka.zadrziOdbacivanje;
    if (odluka.ocistiResidual) residual = null;
    if (!odluka.primijeni) {
      const vrijednost = `${prefiksUnosa}${nastavak}`;
      if (el.value !== vrijednost) el.value = vrijednost;
      return;
    }
    primijeniKandidat(el, el.value, false, kontekst);
  }

  function naPaste(event: ClipboardEvent) {
    if (!mozeUrediti) event.preventDefault();
  }

  function naDrop(event: DragEvent) {
    if (!mozeUrediti) event.preventDefault();
  }

  function naCompositionStart() {
    kontekstPrijeUnosa = null;
    const sesija = smijeZapocetiIme({ mozeUrediti, partijaId, turnToken });
    imeKontekst = sesija;
    // Nova valjana sesija skida residual zaštitu stare kompozicije.
    if (sesija) {
      odbaciRep = false;
      residual = null;
      blokirajSljedeciSubmit = false;
    }
  }

  function naCompositionEnd(event: CompositionEvent) {
    const el = event.currentTarget;
    if (!(el instanceof HTMLInputElement)) return;
    const kontekst = imeKontekst;
    imeKontekst = null;
    if (!imeKontekstVrijedi(kontekst, partijaId, turnToken)) {
      residual = { vrijednost: el.value };
      const vrijednost = `${prefiksUnosa}${nastavak}`;
      if (el.value !== vrijednost) el.value = vrijednost;
      odbaciRep = true;
      blokirajSljedeciSubmit = true;
      return;
    }
    primijeniKandidat(el, el.value);
  }

  /** Sistemski Enter (form submit) — zasebno od klika na Enter gumb. */
  function naSubmit(event: SubmitEvent) {
    event.preventDefault();
    pokusajPoslati(false);
  }

  /** Izričiti klik/aktivacija vizualnog Enter gumba (type=button). */
  function naKlikEnter() {
    pokusajPoslati(true);
  }

  function naPredaj() {
    if (mozePredati) onPredaj();
  }

  function zapamtiSelekcijuIzInputa(el: HTMLInputElement) {
    const puna = prefiksUnosa.length + lokalniNastavak.length;
    logickaSvjeza = false;
    logickaSelekcija = {
      start: el.selectionStart ?? puna,
      end: el.selectionEnd ?? el.selectionStart ?? puna,
    };
  }

  function primijeniTipku(umetanje: string | null, turnTokenGesta: string) {
    const aktualni = turnToken?.trim() || null;
    if (!aktualni || aktualni !== turnTokenGesta.trim()) return;
    const selekcija = trenutnaSelekcija();
    const rezultat = primijeniUredivanjeNastavka({
      prefiks: prefiksUnosa,
      nastavak: lokalniNastavak,
      selectionStart: selekcija.start,
      selectionEnd: selekcija.end,
      umetanje,
      mozeUrediti,
      maxlength,
    });
    if (!rezultat) return;
    zapamtiLokalniNastavak(rezultat.nastavak);
    logickaSvjeza = true;
    logickaSelekcija = { start: rezultat.selectionStart, end: rezultat.selectionEnd };
    onNastavak(rezultat.nastavak);
    queueMicrotask(() => {
      logickaSvjeza = false;
      inputEl?.setSelectionRange(rezultat.selectionStart, rezultat.selectionEnd);
    });
  }
</script>

<form
  class="mobilni-unos"
  class:sivo={siv}
  style:--kk-akcija="{profil.visinaAkcije}px"
  onsubmit={naSubmit}
>
  <div class="mobilni-unos-red">
    <div class="mobilni-unos-polje">
      {#if status === 'cekas-red'}
        <span class="mobilni-unos-cekanje">
          <CekanjeReda tekst="Čekaš svoj red" animirajUvijek={true} />
        </span>
      {:else if status === 'povezivanje'}
        <span class="mobilni-unos-cekanje">Povezivanje…</span>
      {:else if status === 'ispao'}
        <span class="mobilni-unos-cekanje">Ispao si</span>
      {/if}
      <input
        bind:this={inputEl}
        type="text"
        value={mozeUrediti ? `${prefiksUnosa}${lokalniNastavak}` : ''}
        autocomplete="off"
        autocapitalize="none"
        autocorrect="off"
        spellcheck={true}
        inputmode="none"
        enterkeyhint="send"
        maxlength={prefiksUnosa.length + maxlength}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        aria-busy={slanjeUTijeku}
        disabled={!mozeUrediti}
        onfocus={onFokus}
        onblur={onGubitakFokusa}
        onbeforeinput={naBeforeInput}
        onpointerdown={naPointerDownInput}
        onpointerup={(event) => {
          naPointerUpInput(event);
        }}
        onclick={(event) => {
          if (event.currentTarget instanceof HTMLInputElement) {
            zapamtiSelekcijuIzInputa(event.currentTarget);
          }
        }}
        onkeydown={naKeyDown}
        onkeyup={(event) => {
          naKeyUp(event);
          if (event.currentTarget instanceof HTMLInputElement) {
            zapamtiSelekcijuIzInputa(event.currentTarget);
          }
        }}
        oninput={naInput}
        onpaste={naPaste}
        ondrop={naDrop}
        oncompositionstart={naCompositionStart}
        oncompositionend={naCompositionEnd}
      />
    </div>
    <div class="mobilni-unos-akcije">
      {#if xVidljiv}
        <button
          type="button"
          class="mobilni-unos-x"
          aria-label="Ne znam"
          disabled={!mozePredati}
          onpointerdown={zadrziFokus}
          onclick={naPredaj}
        >
          <img
            class="mobilni-unos-ikona"
            src="/ikone/predaja-x.webp"
            alt=""
            width="44"
            height="44"
            draggable="false"
          />
        </button>
      {/if}
      <button
        type="button"
        class="mobilni-unos-enter"
        aria-label="Pošalji"
        disabled={!mozePoslati}
        onpointerdown={zadrziFokus}
        onclick={naKlikEnter}
      >
        <IkonaPosalji varijanta="mobilni" {nizBezGreske} />
      </button>
    </div>
  </div>
  <KaladontTipkovnica
    {mozeUrediti}
    {mozePoslati}
    {turnToken}
    {niski}
    onZnak={(znak, token) => primijeniTipku(znak, token)}
    onBackspace={(token) => primijeniTipku(null, token)}
    onPosalji={naKlikEnter}
  />
</form>

<style>
  .mobilni-unos {
    width: 100%;
  }

  .mobilni-unos-red {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    width: 100%;
    min-height: var(--kk-akcija, 44px);
  }

  .mobilni-unos-polje {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    min-width: 0;
  }

  input {
    width: 100%;
    min-width: 0;
    min-height: var(--kk-akcija, 44px);
    height: var(--kk-akcija, 44px);
    margin: 0;
    padding: 0.55rem 0.7rem;
    border: 1px solid color-mix(in srgb, currentColor 28%, transparent);
    border-radius: 0.55rem;
    background: color-mix(in srgb, Canvas 92%, transparent);
    color: inherit;
    font: inherit;
    font-weight: 600;
    letter-spacing: 0.12em;
  }

  .mobilni-unos-cekanje {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    padding: 0.55rem 0.7rem;
    color: var(--boja-tekst-sekundarni);
    font: inherit;
    font-weight: 600;
    letter-spacing: 0.12em;
    pointer-events: none;
  }

  .mobilni-unos-x,
  .mobilni-unos-enter {
    flex: 0 0 auto;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--kk-akcija, 44px);
    height: var(--kk-akcija, 44px);
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0.55rem;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .mobilni-unos-akcije {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 0.125rem;
  }

  .mobilni-unos-ikona {
    display: block;
    width: 2.75rem;
    height: 2.75rem;
    object-fit: contain;
    pointer-events: none;
    user-select: none;
  }

  .mobilni-unos-x:disabled,
  .mobilni-unos-enter:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .mobilni-unos.sivo input,
  .mobilni-unos.sivo :global(.kaladont-tipkovnica) {
    filter: saturate(0.55);
  }
</style>
