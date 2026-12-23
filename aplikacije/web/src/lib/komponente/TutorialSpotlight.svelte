<script lang="ts">
  import { PORUKE } from 'zajednicko';

  interface Props {
    tekst: string;
    cilj: HTMLElement | null;
    onRazumijem: () => void;
    gumbTekst?: string;
    /** Desktop: kartica stoji gore, preko avatara, da unos ostane vidljiv. */
    polozaj?: 'sredina' | 'gore';
  }

  let {
    tekst,
    cilj,
    onRazumijem,
    gumbTekst = PORUKE.tutorialRazumijem,
    polozaj = 'sredina',
  }: Props = $props();

  let okvir = $state({ top: 0, left: 0, width: 0, height: 0, spreman: false });
  let karticaEl = $state<HTMLElement | null>(null);
  let pomakGore = $state<{ top: number; left: number } | null>(null);

  function izmjeri() {
    if (!cilj) {
      okvir = { top: 0, left: 0, width: 0, height: 0, spreman: false };
    } else {
      const r = cilj.getBoundingClientRect();
      const pad = 8;
      okvir = {
        top: Math.max(8, r.top - pad),
        left: Math.max(8, r.left - pad),
        width: Math.min(window.innerWidth - 16, r.width + pad * 2),
        height: Math.min(window.innerHeight - 16, r.height + pad * 2),
        spreman: r.width > 0 && r.height > 0,
      };
    }
    pozicionirajGore();
  }

  function pozicionirajGore() {
    if (polozaj !== 'gore' || window.innerWidth < 1000 || !karticaEl) {
      if (karticaEl) {
        karticaEl.style.maxHeight = '';
        karticaEl.style.overflowY = '';
      }
      pomakGore = null;
      return;
    }
    const unos = (cilj?.closest('.zona-poteza') as HTMLElement | null) ?? cilj;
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
    pomakGore = { top, left };
  }

  $effect(() => {
    void cilj;
    void polozaj;
    void tekst;
    izmjeri();
    const naPromjenu = (event?: Event) => {
      if (event?.target instanceof Node && karticaEl?.contains(event.target)) return;
      izmjeri();
    };
    window.addEventListener('resize', naPromjenu);
    window.addEventListener('scroll', naPromjenu, true);
    const id = window.setInterval(izmjeri, 250);
    return () => {
      window.removeEventListener('resize', naPromjenu);
      window.removeEventListener('scroll', naPromjenu, true);
      window.clearInterval(id);
    };
  });
</script>

<div
  class={['tutorial-sloj', { gore: polozaj === 'gore' && pomakGore !== null }]}
  role="dialog"
  aria-modal="true"
  aria-labelledby="tutorial-tekst"
  data-testid="tutorial-spotlight"
>
  <div class="tutorial-zatamnjenje" aria-hidden="true"></div>
  {#if okvir.spreman}
    <div
      class="tutorial-rupa"
      style:top="{okvir.top}px"
      style:left="{okvir.left}px"
      style:width="{okvir.width}px"
      style:height="{okvir.height}px"
    ></div>
  {/if}
  <div
    class="tutorial-kartica"
    bind:this={karticaEl}
    style:top={pomakGore ? `${pomakGore.top}px` : undefined}
    style:left={pomakGore ? `${pomakGore.left}px` : undefined}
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
    z-index: 80;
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
  .tutorial-rupa {
    position: absolute;
    border-radius: 16px;
    box-shadow: 0 0 0 9999px rgb(8 10 18 / 0.78);
    outline: 3px solid #f5c542;
    pointer-events: none;
    z-index: 1;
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
  .tutorial-sloj.gore .tutorial-kartica {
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
