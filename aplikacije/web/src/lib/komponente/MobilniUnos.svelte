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
    primijeniIzmjenuPrekoGranicePrefiksa,
    primijeniUredivanjeNastavka,
    smijeZapocetiIme,
    umetanjeIzBeforeInput,
    type ImeKontekst,
    type ImeResidual,
  } from '$lib/mobilni-unos-vrijednost.js';
  import CekanjeReda from './CekanjeReda.svelte';
  import { TEKST_BOT_RAZMISLJA } from '$lib/bot-razmislja.js';
  import IkonaPosalji from './IkonaPosalji.svelte';
  import KaladontTipkovnica from './KaladontTipkovnica.svelte';
  import {
    clickJeDuplikatPointera,
    ponoviPotres,
    profilTipkovnice,
    smijeAktiviratiOtpustanjePointera,
    tockaJeUnutarPravokutnika,
    zapamtiAktivacijuPointera,
    type AktivacijePointera,
  } from '$lib/kaladont-tipkovnica.js';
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
    slanjeUTijeku,
    nizBezGreske,
    ariaInvalid,
    potres = 0,
    ariaDescribedBy,
    partijaId,
    turnToken,
    onNastavak,
    onPosalji,
    onFokus = () => {},
    onGubitakFokusa = () => {},
    skrivena = false,
    zakljucanaRijec = null,
    tekstCekanja = 'Čekaš svoj red',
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
    slanjeUTijeku: boolean;
    nizBezGreske: number;
    ariaInvalid: boolean;
    /** Broj odbijanja dok unos pokazuje grešku. 0 gasi crvenilo i potres. */
    potres?: number;
    ariaDescribedBy?: string | undefined;
    partijaId: string | null;
    turnToken: string | null;
    onNastavak: (v: string) => void;
    onPosalji: () => void;
    onFokus?: (event: FocusEvent) => void;
    onGubitakFokusa?: (event: FocusEvent) => void;
    /** Info sloj je preko; čvor ostaje u DOM-u i drži visinu. */
    skrivena?: boolean;
    /** Tutorial pauza: prikaži odigranu riječ iako unos nije za uređivanje. */
    zakljucanaRijec?: string | null;
    /** Čekanje tuđeg poteza; bot na potezu šalje „Bot razmišlja…”. */
    tekstCekanja?: string;
  } = $props();

  const prefiksUnosa = $derived(normalizirajNastavak(prefiks));
  const prikazZakljucaneRijeci = $derived(zakljucanaRijec ? normalizirajNastavak(zakljucanaRijec) : '');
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
      const granica = prefiksUnosa.length;
      if (zastita.urediPrekoGranice) {
        const umetanje = umetanjeIzBeforeInput({
          inputType: event.inputType,
          data: event.data,
          dataTransferText: event.dataTransfer?.getData('text/plain') ?? null,
        });
        if (umetanje !== undefined) {
          const rezultat = primijeniIzmjenuPrekoGranicePrefiksa({
            prefiks: prefiksUnosa,
            nastavak: lokalniNastavak,
            selectionStart: start,
            selectionEnd: end,
            umetanje,
            mozeUrediti,
            maxlength,
          });
          if (rezultat) {
            zapamtiLokalniNastavak(rezultat.nastavak);
            logickaSvjeza = true;
            logickaSelekcija = {
              start: rezultat.selectionStart,
              end: rezultat.selectionEnd,
            };
            el.value = `${prefiksUnosa}${rezultat.nastavak}`;
            el.setSelectionRange(rezultat.selectionStart, rezultat.selectionEnd);
            onNastavak(rezultat.nastavak);
            queueMicrotask(() => {
              logickaSvjeza = false;
              inputEl?.setSelectionRange(rezultat.selectionStart, rezultat.selectionEnd);
            });
            return;
          }
        }
      }
      el.setSelectionRange(Math.max(start, granica), Math.max(end, granica));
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

  let enterPointerId: number | null = null;
  let aktivacijaEntera: AktivacijePointera = {};

  function naPointerDownEnter(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    enterPointerId = event.pointerId;
  }

  function naPointerUpEnter(event: PointerEvent) {
    const zapamceni = enterPointerId;
    if (zapamceni === event.pointerId) enterPointerId = null;
    const gumb = event.currentTarget;
    const unutar =
      gumb instanceof HTMLElement &&
      tockaJeUnutarPravokutnika(event.clientX, event.clientY, gumb.getBoundingClientRect());
    if (zapamceni === event.pointerId && event.button === 0) {
      aktivacijaEntera = zapamtiAktivacijuPointera(aktivacijaEntera, 'enter', performance.now());
    }
    if (
      !smijeAktiviratiOtpustanjePointera({
        button: event.button,
        pointerId: event.pointerId,
        zapamceniPointerId: zapamceni,
        unutar,
        onemogucen: !mozePoslati || (gumb instanceof HTMLButtonElement && gumb.disabled),
      })
    ) {
      return;
    }
    naKlikEnter();
  }

  function naPrekidEnterPointera(event: PointerEvent) {
    if (enterPointerId !== event.pointerId) return;
    enterPointerId = null;
    aktivacijaEntera = zapamtiAktivacijuPointera(aktivacijaEntera, 'enter', performance.now());
  }

  function naAktivacijuEnter() {
    if (clickJeDuplikatPointera(aktivacijaEntera, 'enter', performance.now())) return;
    naKlikEnter();
  }

  function naKeyDown(event: KeyboardEvent) {
    if (!mozeUrediti && event.key !== 'Tab' && event.cancelable) {
      event.preventDefault();
      return;
    }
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
  class:dock-skriven={skrivena}
  style:--kk-akcija="{profil.visinaAkcije}px"
  onsubmit={naSubmit}
>
  <div class="mobilni-unos-red">
    <div class="mobilni-unos-polje">
      {#if status === 'cekas-red'}
        <span class="mobilni-unos-cekanje" inert={skrivena || undefined}>
          <CekanjeReda
            tekst={tekstCekanja}
            animirajUvijek={true}
            prikaziTocke={tekstCekanja !== TEKST_BOT_RAZMISLJA}
          />
        </span>
      {:else if status === 'povezivanje'}
        <span class="mobilni-unos-cekanje" inert={skrivena || undefined}>Povezivanje…</span>
      {:else if status === 'ispao'}
        <span class="mobilni-unos-cekanje" inert={skrivena || undefined}>Ispao si</span>
      {/if}
      <input
        bind:this={inputEl}
        type="text"
        value={prikazZakljucaneRijeci || (mozeUrediti ? `${prefiksUnosa}${lokalniNastavak}` : '')}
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
        use:ponoviPotres={potres}
        aria-busy={slanjeUTijeku}
        readonly={!mozeUrediti || Boolean(prikazZakljucaneRijeci)}
        aria-disabled={!mozeUrediti || Boolean(prikazZakljucaneRijeci)}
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
    <button
      type="button"
      class="mobilni-enter"
      class:mobilni-enter--vatra={nizBezGreske >= 3}
      data-testid="tipka-enter"
      aria-label="Pošalji"
      disabled={!mozePoslati}
      inert={skrivena || undefined}
      onpointerdown={naPointerDownEnter}
      onpointerup={naPointerUpEnter}
      onpointercancel={naPrekidEnterPointera}
      onclick={naAktivacijuEnter}
    >
      <span class="mobilni-enter-ikona" class:potres={potres > 0}>
        <IkonaPosalji varijanta="mobilni" {nizBezGreske} />
      </span>
    </button>
  </div>
  <KaladontTipkovnica
    {mozeUrediti}
    {turnToken}
    {skrivena}
    {niski}
    onZnak={(znak, token) => primijeniTipku(znak, token)}
    onBackspace={(token) => primijeniTipku(null, token)}
  />
</form>

<style>
  .mobilni-unos {
    width: 100%;
    padding-top: 0;
    overflow: visible;
  }

  .mobilni-unos.dock-skriven .mobilni-unos-cekanje,
  .mobilni-unos.dock-skriven .mobilni-enter,
  .mobilni-unos.dock-skriven :global(.kaladont-tipkovnica) {
    visibility: hidden;
  }
  .mobilni-unos.dock-skriven input {
    opacity: 0;
    clip-path: inset(50%);
    caret-color: transparent;
  }

  .mobilni-unos-red {
    display: flex;
    align-items: stretch;
    gap: 8px;
    width: 100%;
    height: var(--kk-akcija, 44px);
    min-height: var(--kk-akcija, 44px);
    max-height: var(--kk-akcija, 44px);
    padding-inline: var(--razmak-12);
    overflow: visible;
  }

  .mobilni-enter {
    position: relative;
    flex: 0 0 var(--kk-akcija, 44px);
    box-sizing: border-box;
    width: var(--kk-akcija, 44px);
    height: var(--kk-akcija, 44px);
    min-height: 0;
    max-height: var(--kk-akcija, 44px);
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0.55rem;
    overflow: visible;
    background: var(--boja-mint);
    color: var(--boja-tekst);
    cursor: pointer;
  }

  .mobilni-enter:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .mobilni-enter--vatra {
    z-index: 3;
    overflow: visible;
    border-radius: 0;
  }

  .mobilni-enter-ikona {
    position: absolute;
    inset: 0;
    display: block;
    pointer-events: none;
  }

  button.mobilni-enter .mobilni-enter-ikona :global(.ikona-posalji.ikona-posalji--mobilni) {
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
  }

  /* Platno 256 px, nacrtani kvadrat ~180 px. Povećanje puni gumb visine polja. */
  button.mobilni-enter .mobilni-enter-ikona :global(img) {
    transform: scale(1.45);
  }

  .mobilni-enter-ikona.potres {
    animation: potres-entera 320ms ease-in-out;
  }

  @keyframes potres-entera {
    0%,
    100% { transform: translateX(0); }
    20% { transform: translateX(-3px); }
    40% { transform: translateX(3px); }
    60% { transform: translateX(-2px); }
    80% { transform: translateX(2px); }
  }

  /* Potres gumba je povratna informacija o odbijanju — ne gasi se uz reduced motion. */
  .mobilni-unos-polje {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }

  input {
    width: 100%;
    min-width: 0;
    height: 100%;
    min-height: 0;
    max-height: 100%;
    margin: 0;
    padding: 0.4rem 0.7rem 0.3rem;
    border: 1px solid color-mix(in srgb, currentColor 28%, transparent);
    border-radius: 0.55rem;
    background: color-mix(in srgb, Canvas 92%, transparent);
    color: inherit;
    font: inherit;
    font-weight: 600;
    line-height: 1.4;
    letter-spacing: var(--razmak-slova-rijeci);
    text-transform: uppercase;
  }

  /* Isto crvenilo kao desktop odbijanje (poraz-pozadina + akcent obrub),
     a potres se ne gasi uz reduced motion — vidi blok ispod. */
  input[aria-invalid='true'] {
    border-color: var(--boja-akcent);
    background: var(--boja-poraz-pozadina);
    animation: potres-unosa 320ms ease-in-out;
  }

  @keyframes potres-unosa {
    0%,
    100% { transform: translateX(0); }
    20% { transform: translateX(-3px); }
    40% { transform: translateX(3px); }
    60% { transform: translateX(-2px); }
    80% { transform: translateX(2px); }
  }

  /* Potres odbijene riječi ostaje i kad je reduced motion uključen. */
  @media (prefers-reduced-motion: reduce) {
    input[aria-invalid='true'] {
      animation: potres-unosa 320ms ease-in-out;
    }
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

  .mobilni-unos.sivo input,
  .mobilni-unos.sivo :global(.kaladont-tipkovnica) {
    filter: saturate(0.55);
  }
  .mobilni-unos.sivo input {
    caret-color: transparent;
  }
</style>
