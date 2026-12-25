<script lang="ts">
  import { untrack } from 'svelte';
  import { PORUKE } from 'zajednicko';
  import {
    odrediPolozajKarticeUzCilj,
    odrediStrelicuDoCilja,
    okvirIzPravokutnika,
    spojiBliskeOkvire,
    unijaPravokutnika,
    type OkvirSpotlighta,
    type Pravokutnik,
    type StrelicaSpotlighta,
  } from '$lib/tutorial-spotlight.js';

  interface Props {
    tekst: string;
    dohvatiCiljeve: () => HTMLElement[];
    onRazumijem: () => void;
    gumbTekst?: string;
    /** Unos: kartica stoji iznad riječi i polja. */
    polozaj?: 'sredina' | 'gore' | 'predaja';
    dohvatiStrelicuCilj?: () => HTMLElement | null;
    prethodnaRijec?: string;
    predlozenaRijec?: string;
  }

  let {
    tekst,
    dohvatiCiljeve,
    onRazumijem,
    gumbTekst = PORUKE.tutorialRazumijem,
    polozaj = 'sredina',
    dohvatiStrelicuCilj,
    prethodnaRijec = '',
    predlozenaRijec = '',
  }: Props = $props();

  let okvir = $state<OkvirSpotlighta>({ top: 0, left: 0, width: 0, height: 0, spreman: false });
  let okviri = $state<OkvirSpotlighta[]>([]);
  let karticaEl = $state<HTMLElement | null>(null);
  let pomakKartice = $state<{ top: number; left: number } | null>(null);
  let strelica = $state<StrelicaSpotlighta | null>(null);
  let ciljevi: HTMLElement[] = [];

  function viewport(): { width: number; height: number } {
    return { width: window.innerWidth, height: window.innerHeight };
  }

  function istiOkvir(a: OkvirSpotlighta, b: OkvirSpotlighta): boolean {
    return (
      a.spreman === b.spreman &&
      a.top === b.top &&
      a.left === b.left &&
      a.width === b.width &&
      a.height === b.height
    );
  }

  function istiPomak(
    a: { top: number; left: number } | null,
    b: { top: number; left: number } | null,
  ): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    return a.top === b.top && a.left === b.left;
  }

  function pravokutnikElementa(el: HTMLElement): Pravokutnik {
    const r = el.getBoundingClientRect();
    return { top: r.top, left: r.left, width: r.width, height: r.height };
  }

  function istiOkviri(a: OkvirSpotlighta[], b: OkvirSpotlighta[]): boolean {
    return a.length === b.length && a.every((okvirA, i) => istiOkvir(okvirA, b[i]!));
  }

  function izmjeri() {
    ciljevi = dohvatiCiljeve().filter((el) => el.isConnected);
    const sljedeciOkviri = spojiBliskeOkvire(
      ciljevi.map((el) => okvirIzPravokutnika(pravokutnikElementa(el), viewport())),
    );
    if (!istiOkviri(okviri, sljedeciOkviri)) okviri = sljedeciOkviri;
    const unija = unijaPravokutnika(sljedeciOkviri);
    const sljedeci = unija
      ? { ...unija, spreman: true }
      : { top: 0, left: 0, width: 0, height: 0, spreman: false };
    if (!istiOkvir(okvir, sljedeci)) okvir = sljedeci;
    pozicionirajKarticu();
  }

  function pozicionirajKarticu() {
    if (!karticaEl) {
      if (pomakKartice !== null) pomakKartice = null;
      if (strelica !== null) strelica = null;
      return;
    }
    if ((polozaj === 'gore' || polozaj === 'predaja') && window.innerWidth >= 1000) {
      pozicionirajGore();
      return;
    }
    if (polozaj === 'predaja') {
      pozicionirajIspodCilja();
      return;
    }
    karticaEl.style.maxHeight = '';
    karticaEl.style.overflowY = '';
    const ciljniOkvir = okviri[0] ?? okvir;
    if (polozaj === 'gore' && ciljniOkvir.spreman) {
      const dostupno = Math.max(96, ciljniOkvir.top - 32);
      if (karticaEl.offsetHeight > dostupno) {
        karticaEl.style.maxHeight = `${dostupno}px`;
        karticaEl.style.overflowY = 'auto';
      }
    }
    const sljedeci = odrediPolozajKarticeUzCilj({
      kartica: { width: karticaEl.offsetWidth, height: karticaEl.offsetHeight },
      okvir: ciljniOkvir,
      viewport: viewport(),
      preferirajIznad: polozaj === 'gore',
    });
    if (!istiPomak(pomakKartice, sljedeci)) pomakKartice = sljedeci;
    pozicionirajStrelicu();
  }

  function istaStrelica(a: StrelicaSpotlighta | null, b: StrelicaSpotlighta | null): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    return a.x1 === b.x1 && a.y1 === b.y1 && a.x2 === b.x2 && a.y2 === b.y2;
  }

  function pozicionirajStrelicu() {
    const cilj = dohvatiStrelicuCilj?.() ?? null;
    if (!karticaEl || !cilj || !cilj.isConnected) {
      if (strelica !== null) strelica = null;
      return;
    }
    const kartica = karticaEl.getBoundingClientRect();
    const meta = cilj.getBoundingClientRect();
    const sljedeca = odrediStrelicuDoCilja({
      kartica: { top: kartica.top, left: kartica.left, width: kartica.width, height: kartica.height },
      cilj: { top: meta.top, left: meta.left, width: meta.width, height: meta.height },
    });
    if (!istaStrelica(strelica, sljedeca)) strelica = sljedeca;
  }

  function pozicionirajIspodCilja() {
    if (!karticaEl) {
      if (pomakKartice !== null) pomakKartice = null;
      if (strelica !== null) strelica = null;
      return;
    }
    karticaEl.style.maxHeight = '';
    karticaEl.style.overflowY = '';
    const cilj = okviri[0] ?? okvir;
    const visina = karticaEl.offsetHeight;
    const sirina = karticaEl.offsetWidth;
    const top = cilj.spreman
      ? Math.min(cilj.top + cilj.height + 16, window.innerHeight - visina - 16)
      : Math.max(16, (window.innerHeight - visina) / 2);
    const left = Math.max(16, (window.innerWidth - sirina) / 2);
    const sljedeci = { top: Math.max(16, top), left };
    if (!istiPomak(pomakKartice, sljedeci)) pomakKartice = sljedeci;
    pozicionirajStrelicu();
  }

  function pozicionirajGore() {
    if (!karticaEl) {
      if (pomakKartice !== null) pomakKartice = null;
      return;
    }
    const unos = ciljevi[0] ?? null;
    const avatari = document.querySelector('.igraci-red');
    // Prirodnu visinu mjeri bez prethodnog ograničenja, inače se kartica naizmjence skraćuje i raste.
    const scrollPrije = karticaEl.scrollTop;
    karticaEl.style.maxHeight = '';
    karticaEl.style.overflowY = '';
    const visina = karticaEl.offsetHeight;
    const sirina = karticaEl.offsetWidth;
    const unosVrh = okvir.spreman ? okvir.top : unos ? unos.getBoundingClientRect().top : window.innerHeight;
    const avatarVrh = avatari instanceof HTMLElement ? avatari.getBoundingClientRect().top : 24;
    // Kartica mora stati iznad unosa; na niskom viewportu se skrati i skrola, umjesto da prekrije polje.
    const dostupno = Math.max(96, unosVrh - 28);
    if (visina > dostupno) {
      karticaEl.style.maxHeight = `${dostupno}px`;
      karticaEl.style.overflowY = 'auto';
      karticaEl.scrollTop = scrollPrije;
    }
    const visinaKartice = Math.min(visina, dostupno);
    const maxVrh = unosVrh - 16 - visinaKartice;
    // Donji rub ostaje iznad unosa i kad kartica mora krenuti od vrha ili iznad njega.
    const top = Math.min(Math.max(16, avatarVrh), maxVrh);
    const left = Math.max(16, (window.innerWidth - sirina) / 2);
    const sljedeci = { top, left };
    if (!istiPomak(pomakKartice, sljedeci)) pomakKartice = sljedeci;
    pozicionirajStrelicu();
  }

  $effect(() => {
    void dohvatiCiljeve;
    void dohvatiStrelicuCilj;
    void polozaj;
    void tekst;
    void prethodnaRijec;
    void predlozenaRijec;
    untrack(() => izmjeri());
    const naPromjenu = (event?: Event) => {
      if (event?.target instanceof Node && karticaEl?.contains(event.target)) return;
      izmjeri();
    };
    window.addEventListener('resize', naPromjenu);
    window.addEventListener('orientationchange', naPromjenu);
    window.addEventListener('scroll', naPromjenu, true);
    window.visualViewport?.addEventListener('resize', naPromjenu);
    window.visualViewport?.addEventListener('scroll', naPromjenu);
    const promatrac = new ResizeObserver(() => izmjeri());
    const mutacije = new MutationObserver(() => izmjeri());
    const pratiCiljeve = (elementi: HTMLElement[]) => {
      promatrac.disconnect();
      mutacije.disconnect();
      for (const el of elementi) {
        promatrac.observe(el);
        mutacije.observe(el, { childList: true, subtree: true, characterData: true });
      }
      if (karticaEl) promatrac.observe(karticaEl);
    };
    pratiCiljeve(ciljevi);
    let kadar = 0;
    const zakaziIzmjeri = () => {
      izmjeri();
      cancelAnimationFrame(kadar);
      kadar = requestAnimationFrame(() => izmjeri());
    };
    zakaziIzmjeri();
    let ziv = true;
    void document.fonts?.ready.then(() => {
      if (ziv) izmjeri();
    });
    const id = window.setInterval(() => {
      const sljedeci = dohvatiCiljeve().filter((el) => el.isConnected);
      const isti =
        sljedeci.length === ciljevi.length && sljedeci.every((el, i) => el === ciljevi[i]);
      if (!isti) pratiCiljeve(sljedeci);
      izmjeri();
    }, 250);
    return () => {
      ziv = false;
      window.removeEventListener('resize', naPromjenu);
      window.removeEventListener('orientationchange', naPromjenu);
      window.removeEventListener('scroll', naPromjenu, true);
      window.visualViewport?.removeEventListener('resize', naPromjenu);
      window.visualViewport?.removeEventListener('scroll', naPromjenu);
      promatrac.disconnect();
      mutacije.disconnect();
      cancelAnimationFrame(kadar);
      window.clearInterval(id);
    };
  });
</script>

<div
  class={['tutorial-sloj', { pomaknuta: pomakKartice !== null }]}
  role="dialog"
  aria-modal="true"
  aria-labelledby="tutorial-tekst"
  data-testid="tutorial-spotlight"
>
  <div
    class={['tutorial-zatamnjenje', { rupa: okviri.length > 0 }]}
    aria-hidden="true"
  ></div>
  {#if okviri.length > 0}
    <svg class="tutorial-maska" aria-hidden="true">
      <defs>
        <mask id="tutorial-spotlight-maska">
          <rect x="0" y="0" width="100%" height="100%" fill="white"></rect>
          {#each okviri as rupa (rupa.top + ':' + rupa.left + ':' + rupa.width + ':' + rupa.height)}
            <rect
              x={rupa.left}
              y={rupa.top}
              width={rupa.width}
              height={rupa.height}
              rx="16"
              fill="black"
            ></rect>
          {/each}
        </mask>
      </defs>
      <rect
        x="0"
        y="0"
        width="100%"
        height="100%"
        fill="rgb(8 10 18 / 0.78)"
        mask="url(#tutorial-spotlight-maska)"
      ></rect>
    </svg>
    {#each okviri as rupa (rupa.top + ':' + rupa.left + ':' + rupa.width + ':' + rupa.height)}
      <div
        class="tutorial-rupa"
        data-testid="tutorial-rupa"
        style:top="{rupa.top}px"
        style:left="{rupa.left}px"
        style:width="{rupa.width}px"
        style:height="{rupa.height}px"
      ></div>
    {/each}
  {/if}
  {#if strelica}
    <svg class="tutorial-strelica" data-testid="tutorial-strelica" aria-hidden="true">
      <defs>
        <marker id="tutorial-strelica-vrh" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
          <path d="M0 0 L10 5 L0 10 Z" fill="#f5c542"></path>
        </marker>
      </defs>
      <line
        x1={strelica.x1}
        y1={strelica.y1}
        x2={strelica.x2}
        y2={strelica.y2}
        stroke="#f5c542"
        stroke-width="4"
        marker-end="url(#tutorial-strelica-vrh)"
      ></line>
    </svg>
  {/if}
  <div
    class="tutorial-kartica"
    bind:this={karticaEl}
    style:top={pomakKartice ? `${pomakKartice.top}px` : undefined}
    style:left={pomakKartice ? `${pomakKartice.left}px` : undefined}
  >
    {#if prethodnaRijec && predlozenaRijec}
      <p id="tutorial-tekst">
        Igrač prije tebe je rekao
        <strong class="tutorial-rijec" data-testid="tutorial-prethodna-rijec">{prethodnaRijec}</strong>.
        Pošto je tutorial, pomoći ćemo ti — ako napišeš
        <strong class="tutorial-rijec" data-testid="tutorial-predlozena-rijec">{predlozenaRijec}</strong>,
        izbacit ćeš ga!
      </p>
    {:else}
      <p id="tutorial-tekst">{tekst}</p>
    {/if}
    <button type="button" class="tutorial-razumijem" data-testid="tutorial-razumijem" onclick={onRazumijem}>
      {gumbTekst}
    </button>
  </div>
</div>

<style>
  .tutorial-sloj {
    position: fixed;
    inset: 0;
    /* Iznad mobilnog docka (1100), ispod dijaloga (2000). */
    z-index: 1200;
    pointer-events: none;
    display: grid;
    place-items: center;
    padding: 20px 16px;
  }
  .tutorial-zatamnjenje {
    position: absolute;
    inset: 0;
    background: rgb(8 10 18 / 0.78);
    pointer-events: auto;
  }
  /* Kad rupa postoji, zatamnjenje samo hvata klikove; tamu crta sjena rupe. */
  .tutorial-zatamnjenje.rupa {
    background: transparent;
  }
  .tutorial-maska {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 1;
  }
  .tutorial-rupa {
    position: absolute;
    border-radius: 16px;
    outline: 3px solid #f5c542;
    pointer-events: none;
    z-index: 1;
    background: transparent;
  }
  .tutorial-kartica {
    position: relative;
    width: min(36rem, calc(100vw - 32px));
    background: #1b2030;
    color: #f4f1e8;
    border: 2px solid rgb(245 197 66 / 0.7);
    border-radius: 22px;
    padding: 28px 24px 22px;
    z-index: 2;
    pointer-events: auto;
    display: grid;
    gap: 20px;
    box-shadow: 0 18px 48px rgb(0 0 0 / 0.45);
  }
  .tutorial-sloj.pomaknuta .tutorial-kartica {
    position: absolute;
    margin: 0;
  }
  .tutorial-strelica {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 3;
    overflow: visible;
  }
  .tutorial-kartica p {
    margin: 0;
    font-size: clamp(1.15rem, 2.6vw, 1.45rem);
    line-height: 1.45;
    font-weight: 650;
    text-align: center;
  }
  .tutorial-rijec {
    color: #f5c542;
    font-weight: 800;
  }
  .tutorial-razumijem {
    justify-self: center;
    min-height: 52px;
    min-width: 12rem;
    padding: 0 28px;
    border: 0;
    border-radius: 999px;
    background: #f5c542;
    color: #1b2030;
    font-size: 1.1rem;
    font-weight: 800;
    cursor: pointer;
  }
</style>
