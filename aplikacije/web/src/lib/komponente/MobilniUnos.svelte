<script lang="ts">
  import { CornerDownLeft, X } from 'lucide-svelte';
  import {
    imeKontekstVrijedi,
    izracunajRestoreSelekciju,
    odlukaBeforeInputNakonOdbaceneIme,
    odlukaPouzdanogGestaZaImeReset,
    odlukaSubmitNakonImeSesije,
    odlukaUlazaNakonImeSesije,
    prihvatiIzmjenuNastavka,
    smijeZapocetiIme,
    type ImeKontekst,
  } from '$lib/mobilni-unos-vrijednost.js';

  /** Stalni mobilni unos riječi (#222 C02) — kontrolirani input bez disabled/readonly. */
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
    ariaInvalid,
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
    ariaInvalid: boolean;
    partijaId: string | null;
    turnToken: string | null;
    onNastavak: (v: string) => void;
    onPosalji: () => void;
    onPredaj: () => void;
  } = $props();

  /** Aktivna IME kompozicija vezana uz partiju/potez u trenutku početka. */
  let imeKontekst = $state<ImeKontekst | null>(null);
  /** Nakon nevaljanog compositionend — blokiraj zakašnjele input do pouzdanog gestusa. */
  let odbaciUlazDoGestikulacije = $state(false);
  /** Sistemski Enter odmah nakon nevaljanog compositionend ne smije poslati. */
  let blokirajSljedeciSubmit = $state(false);
  /** Enter koji zatvara valjanu kompoziciju — potroši submit, ne šalji u istom gestu. */
  let potrosiSubmitNakonKompozicije = $state(false);

  function zadrziFokus(event: PointerEvent) {
    event.preventDefault();
  }

  function skiniImeZastitePouzdaniGestom() {
    const odluka = odlukaPouzdanogGestaZaImeReset({
      odbaciUlazDoGestikulacije,
      blokirajSljedeciSubmit,
      potrosiSubmitNakonKompozicije,
    });
    if (odluka.skiniOdbacivanje) odbaciUlazDoGestikulacije = false;
    if (odluka.skiniBlokaduSubmit) blokirajSljedeciSubmit = false;
    if (odluka.skiniPotrosiKompoziciju) potrosiSubmitNakonKompozicije = false;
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

  function naBeforeInput(event: InputEvent) {
    const odluka = odlukaBeforeInputNakonOdbaceneIme({
      mozeUrediti,
      cancelable: event.cancelable,
    });
    if (odluka.preventDefault) event.preventDefault();
    // Namjerno ne skidamo odbacivanje — beforeinput može biti IME ostatak.
  }

  function naPointerDownInput() {
    skiniImeZastitePouzdaniGestom();
  }

  function naInput(event: Event) {
    const el = event.currentTarget;
    if (!(el instanceof HTMLInputElement)) return;
    if (event instanceof InputEvent && event.isComposing) return;
    const odluka = odlukaUlazaNakonImeSesije({
      imeUTijeku: Boolean(imeKontekst),
      odbaciUlazDoGestikulacije,
    });
    odbaciUlazDoGestikulacije = odluka.zadrziOdbacivanje;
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
    imeKontekst = smijeZapocetiIme({ mozeUrediti, partijaId, turnToken });
  }

  function naCompositionEnd(event: CompositionEvent) {
    const el = event.currentTarget;
    if (!(el instanceof HTMLInputElement)) return;
    const kontekst = imeKontekst;
    imeKontekst = null;
    // Enter (ili ekvivalent) koji zatvara kompoziciju ne smije odmah poslati.
    potrosiSubmitNakonKompozicije = true;
    if (!imeKontekstVrijedi(kontekst, partijaId, turnToken)) {
      // Zastarjeli IME kraj (promjena poteza) — ne upisuj u draft; vrati DOM.
      if (el.value !== nastavak) el.value = nastavak;
      odbaciUlazDoGestikulacije = true;
      blokirajSljedeciSubmit = true;
      return;
    }
    primijeniKandidat(el, el.value);
  }

  function naSubmit(event: SubmitEvent) {
    event.preventDefault();
    const odluka = odlukaSubmitNakonImeSesije({
      mozePoslati,
      imeUTijeku: Boolean(imeKontekst),
      blokirajSljedeciSubmit,
      potrosiSubmitNakonKompozicije,
    });
    if (odluka.potrosiBlokadu) blokirajSljedeciSubmit = false;
    if (odluka.potrosiKompoziciju) potrosiSubmitNakonKompozicije = false;
    if (odluka.submit) onPosalji();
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
      spellcheck={false}
      inputmode="text"
      enterkeyhint="send"
      maxlength={maxlength}
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid}
      aria-busy={slanjeUTijeku}
      onbeforeinput={naBeforeInput}
      onpointerdown={naPointerDownInput}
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
        <X size={22} strokeWidth={2.4} aria-hidden="true" />
      </button>
    {/if}
    <button
      type="submit"
      class="mobilni-unos-enter"
      aria-label="Pošalji"
      disabled={!mozePoslati}
      onpointerdown={zadrziFokus}
    >
      <CornerDownLeft size={22} strokeWidth={2.4} aria-hidden="true" />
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
    border: 1px solid color-mix(in srgb, currentColor 28%, transparent);
    border-radius: 0.55rem;
    background: color-mix(in srgb, Canvas 88%, transparent);
    color: inherit;
    cursor: pointer;
  }

  .mobilni-unos-x:disabled,
  .mobilni-unos-enter:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
