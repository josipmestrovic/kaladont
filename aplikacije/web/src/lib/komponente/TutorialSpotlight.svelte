<script lang="ts">
  import { PORUKE } from 'zajednicko';
  import {
    odrediPolozajKarticeUzCilj,
    okvirIzPravokutnika,
    type OkvirSpotlighta,
  } from '$lib/tutorial-spotlight.js';

  interface Props {
    tekst: string;
    dohvatiCilj: () => HTMLElement | null;
    onRazumijem: () => void;
    gumbTekst?: string;
    /** Desktop unos: kartica stoji gore da unos ostane vidljiv. */
    polozaj?: 'sredina' | 'gore';
  }

  let {
    tekst,
    dohvatiCilj,
    onRazumijem,
    gumbTekst = PORUKE.tutorialRazumijem,
    polozaj = 'sredina',
  }: Props = $props();

  let okvir = $state<OkvirSpotlighta>({ top: 0, left: 0, width: 0, height: 0, spreman: false });
  let karticaEl = $state<HTMLElement | null>(null);
  let pomakKartice = $state<{ top: number; left: number } | null>(null);
  let ciljEl: HTMLElement | null = null;

  function viewport(): { width: number; height: number } {
    return { width: window.innerWidth, height: window.innerHeight };
  }

  function izmjeri() {
    const cilj = dohvatiCilj();
    ciljEl = cilj?.isConnected ? cilj : null;
    if (!ciljEl) {
      okvir = { top: 0, left: 0, width: 0, height: 0, spreman: false };
    } else {
      okvir = okvirIzPravokutnika(ciljEl.getBoundingClientRect(), viewport());
    }
    pozicionirajKarticu();
  }

  function pozicionirajKarticu() {
    if (!karticaEl) {
      pomakKartice = null;
      return;
    }
    if (polozaj === 'gore' && window.innerWidth >= 1000) {
      pozicionirajGore();
      return;
    }
    karticaEl.style.maxHeight = '';
    karticaEl.style.overflowY = '';
    pomakKartice = odrediPolozajKarticeUzCilj({
      kartica: { width: karticaEl.offsetWidth, height: karticaEl.offsetHeight },
      okvir,
      viewport: viewport(),
    });
  }

  function pozicionirajGore() {
    if (!karticaEl) {
      pomakKartice = null;
      return;
    }
    const unos = (ciljEl?.closest('.zona-poteza') as HTMLElement | null) ?? ciljEl;
    const avatari = document.querySelector('.igraci-red');
    // Prirodnu visinu mjeri bez prethodnog ograničenja, inače se kartica naizmjence skraćuje i raste.
    const scrollPrije = karticaEl.scrollTop;
    karticaEl.style.maxHeight = '';
    karticaEl.style.overflowY = '';
    const visina = karticaEl.offsetHeight;
    const sirina = karticaEl.offsetWidth;
    const unosVrh = unos ? unos.getBoundingClientRect().top : window.innerHeight;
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
    pomakKartice = { top, left };
  }

  $effect(() => {
    void dohvatiCilj;
    void polozaj;
    void tekst;
    izmjeri();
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
    if (ciljEl) promatrac.observe(ciljEl);
    if (karticaEl) promatrac.observe(karticaEl);
    const id = window.setInterval(() => {
      const sljedeci = dohvatiCilj();
      if (sljedeci !== ciljEl) {
        promatrac.disconnect();
        if (sljedeci) promatrac.observe(sljedeci);
        if (karticaEl) promatrac.observe(karticaEl);
      }
      izmjeri();
    }, 250);
    return () => {
      window.removeEventListener('resize', naPromjenu);
      window.removeEventListener('orientationchange', naPromjenu);
      window.removeEventListener('scroll', naPromjenu, true);
      window.visualViewport?.removeEventListener('resize', naPromjenu);
      window.visualViewport?.removeEventListener('scroll', naPromjenu);
      promatrac.disconnect();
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
    class={['tutorial-zatamnjenje', { rupa: okvir.spreman }]}
    aria-hidden="true"
  ></div>
  {#if okvir.spreman}
    <div
      class="tutorial-rupa"
      data-testid="tutorial-rupa"
      style:top="{okvir.top}px"
      style:left="{okvir.left}px"
      style:width="{okvir.width}px"
      style:height="{okvir.height}px"
    ></div>
  {/if}
  <div
    class="tutorial-kartica"
    bind:this={karticaEl}
    style:top={pomakKartice ? `${pomakKartice.top}px` : undefined}
    style:left={pomakKartice ? `${pomakKartice.left}px` : undefined}
  >
    <p id="tutorial-tekst">{tekst}</p>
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
  .tutorial-rupa {
    position: absolute;
    border-radius: 16px;
    box-shadow: 0 0 0 9999px rgb(8 10 18 / 0.78);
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
  .tutorial-kartica p {
    margin: 0;
    font-size: clamp(1.15rem, 2.6vw, 1.45rem);
    line-height: 1.45;
    font-weight: 650;
    text-align: center;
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
