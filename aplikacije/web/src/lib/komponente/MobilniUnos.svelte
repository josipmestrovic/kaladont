<script lang="ts">
  import {
    imeKontekstVrijedi,
    izracunajRestoreSelekciju,
    jeImePotvrdaEnter,
    jeLegitimniTipkovnickiZnak,
    odlukaBeforeInputNakonOdbaceneIme,
    odlukaKeydownZaImeSubmitZastavice,
    odlukaKeyupZaImeEnter,
    odlukaPouzdanogGestaZaImeReset,
    odlukaSlanjaNakonIme,
    odlukaUlazaNakonImeSesije,
    prihvatiIzmjenuNastavka,
    smijeZapocetiIme,
    type ImeKontekst,
    type ImeResidual,
  } from '$lib/mobilni-unos-vrijednost.js';
  import IkonaPosalji from './IkonaPosalji.svelte';

  /** Stalni mobilni unos riječi (#222 C02/C03). */
  let {
    inputEl = $bindable<HTMLInputElement | null>(null),
    nastavak,
    prefiks,
    maxlength,
    ariaLabel,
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
  }: {
    inputEl?: HTMLInputElement | null;
    nastavak: string;
    prefiks: string;
    maxlength: number;
    ariaLabel: string;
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
  } = $props();

  let imeKontekst = $state<ImeKontekst | null>(null);
  let odbaciRep = $state(false);
  let residual = $state<ImeResidual | null>(null);
  let blokirajSljedeciSubmit = $state(false);
  /** Živi samo dok traje isti fizički Enter pritisak (keydown → keyup / non-compose input). */
  let zadnjiEnterBioImePotvrda = $state(false);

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

  function primijeniKandidat(el: HTMLInputElement, kandidat: string, imeUTijeku = false) {
    const prihvaceno = prihvatiIzmjenuNastavka({
      mozeUrediti,
      kandidat,
      maxlength,
      imeUTijeku,
    });
    const start = el.selectionStart;
    const end = el.selectionEnd;

    if (prihvaceno === null) {
      el.value = nastavak;
      vratiSelekciju(el, kandidat, nastavak, start, end);
      return;
    }

    onNastavak(prihvaceno);
    if (prihvaceno !== kandidat) {
      el.value = prihvaceno;
      vratiSelekciju(el, kandidat, prihvaceno, start, end);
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
    if (odluka.preventDefault) event.preventDefault();
  }

  function naPointerDownInput() {
    skiniImeZastitePouzdaniGestom();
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
      if (el.value !== nastavak) el.value = nastavak;
      return;
    }
    primijeniKandidat(el, el.value);
  }

  function naPaste(event: ClipboardEvent) {
    if (!mozeUrediti) event.preventDefault();
  }

  function naDrop(event: DragEvent) {
    if (!mozeUrediti) event.preventDefault();
  }

  function naCompositionStart() {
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
      if (el.value !== nastavak) el.value = nastavak;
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
</script>

<form class="mobilni-unos" onsubmit={naSubmit}>
  <div class="mobilni-unos-red">
    {#if prefiks}
      <span class="prefiks" aria-hidden="true">{prefiks}</span>
    {/if}
    <input
      bind:this={inputEl}
      type="text"
      value={nastavak}
      autocomplete="off"
      autocapitalize="none"
      autocorrect="off"
      spellcheck={false}
      inputmode="text"
      enterkeyhint="send"
      maxlength={maxlength}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid}
      aria-busy={slanjeUTijeku}
      onbeforeinput={naBeforeInput}
      onpointerdown={naPointerDownInput}
      onkeydown={naKeyDown}
      onkeyup={naKeyUp}
      oninput={naInput}
      onpaste={naPaste}
      ondrop={naDrop}
      oncompositionstart={naCompositionStart}
      oncompositionend={naCompositionEnd}
    />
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
</form>

<style>
  .mobilni-unos {
    width: 100%;
  }

  .mobilni-unos-red {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    width: 100%;
    min-height: 2.75rem;
  }

  .prefiks {
    flex: 0 0 auto;
    font-weight: 700;
    letter-spacing: 0.02em;
    user-select: none;
  }

  input {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 2.75rem;
    margin: 0;
    padding: 0.55rem 0.7rem;
    border: 1px solid color-mix(in srgb, currentColor 28%, transparent);
    border-radius: 0.55rem;
    background: color-mix(in srgb, Canvas 92%, transparent);
    color: inherit;
    font: inherit;
  }

  .mobilni-unos-x,
  .mobilni-unos-enter {
    flex: 0 0 auto;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.75rem;
    height: 2.75rem;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0.55rem;
    background: transparent;
    color: inherit;
    cursor: pointer;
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
</style>
