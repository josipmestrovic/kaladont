<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { zadnjaMobilniViewportSnimka } from '$lib/mobilni-viewport.js';
  import {
    dijagnostikaViewportAktivna,
    inicijalizirajDijagnostikuViewporta,
    izracunajOdrezano,
    vidljiviOkvir,
    type RectViewporta,
  } from '$lib/dijagnostika-mobilni-viewport.js';

  type DogadajOcitanja = 'mount' | 'resize' | 'scroll' | 'interval';

  type Snimka = {
    t: number;
    dogadaj: DogadajOcitanja;
    odrezano: boolean;
    innerHeight: number;
    clientHeight: number;
    scrollY: number;
    vvHeight: number | null;
    vvOffsetTop: number | null;
    vvScale: number | null;
    delta: number | null;
    mgUsableHeight: string;
    layout: { usableHeight: number; hostTop: number; visualBottom: number } | null;
    vidljivoDno: number;
    host: RectViewporta | null;
    scroll: RectViewporta | null;
    unosHost: RectViewporta | null;
    redAkcija: RectViewporta | null;
    elementUSredini: string | null;
  };

  let aktivno = $state(false);
  let skriveno = $state(false);
  let ocitanje = $state<Snimka | null>(null);
  let zadnjaIspravna = $state<Snimka | null>(null);
  let zadnjaNeispravna = $state<Snimka | null>(null);
  let tekstZaRucno = $state<string | null>(null);
  let zadnjiDogadaj: DogadajOcitanja = 'mount';

  function rectOd(el: Element | null): RectViewporta | null {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      x: Math.round(r.x),
      y: Math.round(r.y),
      w: Math.round(r.width),
      h: Math.round(r.height),
    };
  }

  function ocitaj() {
    const host = document.querySelector('.mobilni-gameplay-host');
    const scroll = document.querySelector('.mobilni-scroll');
    const unosHost = document.querySelector('.mobilni-unos-host');
    const unosRect = rectOd(unosHost);
    const red = document.querySelector('.red-akcija');
    const redRect = rectOd(red);
    const vv = window.visualViewport;
    const clientHeight = document.documentElement.clientHeight;
    const okvir = vidljiviOkvir({
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      layoutClientHeight: clientHeight,
      vv: vv
        ? {
          height: vv.height,
          width: vv.width,
          offsetTop: vv.offsetTop,
          offsetLeft: vv.offsetLeft,
        }
        : null,
    });
    let elementUSredini: string | null = null;
    if (redRect && redRect.w > 0 && redRect.h > 0) {
      const el = document.elementFromPoint(
        redRect.x + redRect.w / 2,
        redRect.y + redRect.h / 2,
      );
      const klasa = el?.getAttribute('class')?.split(' ')[0];
      elementUSredini = el ? `${el.tagName.toLowerCase()}${klasa ? `.${klasa}` : ''}` : null;
    }
    const odrezano = izracunajOdrezano({
      dock: unosRect,
      vidljivo: okvir,
    });
    const layout = zadnjaMobilniViewportSnimka();
    const snimka: Snimka = {
      t: Date.now(),
      dogadaj: zadnjiDogadaj,
      odrezano,
      innerHeight: window.innerHeight,
      clientHeight,
      scrollY: Math.round(window.scrollY),
      vvHeight: vv ? Math.round(vv.height) : null,
      vvOffsetTop: vv ? Math.round(vv.offsetTop) : null,
      vvScale: vv ? Math.round(vv.scale * 1000) / 1000 : null,
      delta: vv ? Math.round(window.innerHeight - vv.height) : null,
      mgUsableHeight: host
        ? getComputedStyle(host).getPropertyValue('--mg-usable-height').trim()
        : '',
      layout: layout
        ? {
          usableHeight: Math.round(layout.usableHeight),
          hostTop: Math.round(layout.hostTop),
          visualBottom: Math.round(layout.visualBottom),
        }
        : null,
      vidljivoDno: Math.round(okvir.bottom),
      host: rectOd(host),
      scroll: rectOd(scroll),
      unosHost: unosRect,
      redAkcija: redRect,
      elementUSredini,
    };
    ocitanje = snimka;
    if (odrezano) zadnjaNeispravna = snimka;
    else zadnjaIspravna = snimka;
  }

  function oznaci(dogadaj: DogadajOcitanja) {
    zadnjiDogadaj = dogadaj;
    ocitaj();
  }

  function jsonZaKopiju(): string {
    return JSON.stringify({
      trenutno: ocitanje,
      zadnjaIspravna,
      zadnjaNeispravna,
    }, null, 2);
  }

  async function kopiraj() {
    const tekst = jsonZaKopiju();
    try {
      await navigator.clipboard.writeText(tekst);
      tekstZaRucno = null;
    } catch {
      tekstZaRucno = tekst;
    }
  }

  onMount(() => {
    inicijalizirajDijagnostikuViewporta({ okruzenje: $page.data.okruzenje });
    aktivno = dijagnostikaViewportAktivna();
    if (!aktivno) return;
    oznaci('mount');
    const vv = window.visualViewport;
    const naResize = () => oznaci('resize');
    const naScroll = () => oznaci('scroll');
    window.addEventListener('resize', naResize);
    window.addEventListener('scroll', naScroll, true);
    vv?.addEventListener('resize', naResize);
    vv?.addEventListener('scroll', naScroll);
    const interval = window.setInterval(() => oznaci('interval'), 500);
    return () => {
      window.removeEventListener('resize', naResize);
      window.removeEventListener('scroll', naScroll, true);
      vv?.removeEventListener('resize', naResize);
      vv?.removeEventListener('scroll', naScroll);
      window.clearInterval(interval);
    };
  });
</script>

{#if aktivno && ocitanje}
  {#if skriveno}
    <button
      type="button"
      class="dijagnostika-viewport-tockica"
      aria-label="Prikaži dijagnostiku viewporta"
      onclick={() => { skriveno = false; }}
    ></button>
  {:else}
    <aside class="dijagnostika-viewport" data-testid="dijagnostika-viewport">
      <p class="dijagnostika-viewport__zastava" class:odrezano={ocitanje.odrezano}>
        {ocitanje.odrezano ? 'ODREZANO' : 'vidljivo'}
      </p>
      <p>inner {ocitanje.innerHeight} / client {ocitanje.clientHeight} / y {ocitanje.scrollY}</p>
      <p>vv h {ocitanje.vvHeight ?? '–'} off {ocitanje.vvOffsetTop ?? '–'} sc {ocitanje.vvScale ?? '–'}</p>
      <p>delta {ocitanje.delta ?? '–'} · mg {ocitanje.mgUsableHeight || '–'}</p>
      <p>
        layout {ocitanje.layout
          ? `${ocitanje.layout.usableHeight} top ${ocitanje.layout.hostTop} dno ${ocitanje.layout.visualBottom}`
          : '–'}
      </p>
      <p>
        dock {ocitanje.unosHost
          ? `dno ${ocitanje.unosHost.y + ocitanje.unosHost.h}`
          : '–'} / rub {ocitanje.vidljivoDno}
      </p>
      <p>sredina {ocitanje.elementUSredini ?? '–'}</p>
      <div class="dijagnostika-viewport__gumbi">
        <button type="button" onclick={kopiraj}>Kopiraj</button>
        <button type="button" onclick={() => { skriveno = true; }}>Sakrij</button>
      </div>
      {#if tekstZaRucno}
        <textarea class="dijagnostika-viewport__rucno" readonly rows="4">{tekstZaRucno}</textarea>
      {/if}
    </aside>
  {/if}
{/if}

<style>
  .dijagnostika-viewport,
  .dijagnostika-viewport-tockica {
    position: fixed;
    top: 8px;
    right: 8px;
    z-index: 80;
    box-sizing: border-box;
    margin: 0;
    font-family: var(--font-tijelo);
    font-size: var(--tekst-mikro);
    line-height: 1.3;
  }

  .dijagnostika-viewport {
    width: min(240px, calc(100vw - 16px));
    padding: 8px;
    border-radius: 8px;
    background: rgb(10 16 14 / 88%);
    color: #f4f7f2;
    pointer-events: none;
  }

  .dijagnostika-viewport p {
    margin: 0;
  }

  .dijagnostika-viewport__zastava {
    font-weight: 700;
  }

  .dijagnostika-viewport__zastava.odrezano {
    color: #ffb4a8;
  }

  .dijagnostika-viewport__gumbi {
    display: flex;
    gap: 6px;
    margin-top: 6px;
    pointer-events: auto;
  }

  .dijagnostika-viewport__rucno {
    width: 100%;
    margin-top: 6px;
    pointer-events: auto;
    font: inherit;
    color: inherit;
    background: rgb(0 0 0 / 35%);
  }

  button {
    border: 0;
    border-radius: 6px;
    background: #f4f7f2;
    color: #10211c;
    font: inherit;
    padding: 4px 8px;
  }

  .dijagnostika-viewport-tockica {
    width: 16px;
    height: 16px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: #ffb4a8;
    pointer-events: auto;
  }
</style>
