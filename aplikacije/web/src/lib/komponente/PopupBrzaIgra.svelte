<script lang="ts">
  import { onDestroy } from 'svelte';
  import { X } from 'lucide-svelte';
  import type { StanjeOnlineLjudi } from 'zajednicko';
  import { dohvatiSocket } from '$lib/socket.js';
  import { OPCIJE_BRZE_IGRE, type FormatBrzeIgre } from '$lib/brza-igra-popup.js';
  import { tekstOnlineIgracaPopup } from '$lib/red-cekaonica-prikaz.js';
  import type { UmamiIzvor } from '$lib/umami.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  let {
    otvoren = false,
    izvor = 'naslovnica',
    onZatvori,
    onOdaberi,
  }: {
    otvoren?: boolean;
    izvor?: UmamiIzvor;
    onZatvori: () => void;
    onOdaberi: (format: FormatBrzeIgre) => void;
  } = $props();

  let onlineLjudi = $state<number | null>(null);
  let podlogaEl = $state<HTMLDivElement | null>(null);
  let dijalogEl = $state<HTMLDivElement | null>(null);
  let prethodniFokus: HTMLElement | null = null;

  function naOnlineStanje(payload: StanjeOnlineLjudi) {
    if (typeof payload?.onlineLjudi === 'number' && payload.onlineLjudi >= 0) {
      onlineLjudi = payload.onlineLjudi;
    }
  }

  function pretplatiOnline() {
    try {
      const socket = dohvatiSocket();
      socket.on('online:stanje', naOnlineStanje);
      socket.emit('online:dohvati');
    } catch {
      /* socket još nije spreman */
    }
  }

  function odjaviOnline() {
    try {
      dohvatiSocket().off('online:stanje', naOnlineStanje);
    } catch {
      /* socket već ugašen */
    }
  }

  $effect(() => {
    if (!otvoren) {
      odjaviOnline();
      return;
    }
    prethodniFokus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pretplatiOnline();
    queueMicrotask(() => dijalogEl?.focus());
    return () => odjaviOnline();
  });

  $effect(() => {
    const el = podlogaEl;
    if (!el || typeof document === 'undefined') return;
    document.body.appendChild(el);
    return () => {
      el.remove();
    };
  });

  function zatvori() {
    onZatvori();
    queueMicrotask(() => prethodniFokus?.focus());
  }

  function odaberi(format: FormatBrzeIgre) {
    zabiljeziUmamiDogadjaj('brza-igra-format', { format, izvor });
    onOdaberi(format);
  }

  function naTipku(dogadaj: KeyboardEvent) {
    if (dogadaj.key === 'Escape') {
      dogadaj.stopPropagation();
      zatvori();
    }
  }

  onDestroy(() => {
    odjaviOnline();
  });
</script>

<svelte:window onkeydown={otvoren ? naTipku : undefined} />

{#if otvoren}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="modal-podloga" bind:this={podlogaEl} role="presentation" onclick={zatvori}>
    <div
      bind:this={dijalogEl}
      class="modal-sadrzaj"
      role="dialog"
      aria-modal="true"
      aria-labelledby="naslov-popup-brza-igra"
      tabindex="-1"
      data-testid="popup-brza-igra"
      onclick={(dogadaj) => dogadaj.stopPropagation()}
      onkeydown={naTipku}
    >
      <button type="button" class="zatvori-modal" aria-label="Zatvori" onclick={zatvori}>
        <X size={20} />
      </button>
      <p class="modal-nadnaslov">Brza igra</p>
      <h2 id="naslov-popup-brza-igra">Odaberi format</h2>
      {#if onlineLjudi !== null}
        <p class="online-brojac" data-testid="popup-brza-igra-online">{tekstOnlineIgracaPopup(onlineLjudi)}</p>
      {/if}
      <div class="modal-opcije">
        {#each OPCIJE_BRZE_IGRE as opcija (opcija.format)}
          <button
            type="button"
            class="modal-opcija"
            data-testid={opcija.testId}
            onclick={() => odaberi(opcija.format)}
          >
            <img src={opcija.ikona} alt="" width="56" height="56" />
            <span>
              <strong>{opcija.naziv}</strong>
              <small>{opcija.opis}</small>
            </span>
          </button>
        {/each}
      </div>
    </div>
  </div>
{/if}

<style>
  .modal-podloga {
    position: fixed;
    z-index: 160;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 16px;
    background: var(--boja-zastor);
    backdrop-filter: blur(8px);
  }

  .modal-sadrzaj {
    position: relative;
    max-width: 520px;
    width: 100%;
    max-height: min(92dvh, 720px);
    overflow: auto;
    padding: 30px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: 12px;
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-modal);
    text-align: center;
  }

  .zatvori-modal {
    position: absolute;
    top: 12px;
    right: 12px;
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--boja-tekst-sekundarni);
    cursor: pointer;
  }

  .modal-nadnaslov {
    margin: 0 0 4px;
    color: var(--boja-akcent-tekst);
    font-size: var(--tekst-sitni);
    font-weight: 800;
    text-transform: uppercase;
  }

  .modal-sadrzaj h2 {
    margin: 0 36px 12px;
    font-size: 31px;
    line-height: var(--visina-reda-naslov);
  }

  .online-brojac {
    margin: 0 0 18px;
    color: var(--boja-tekst-sekundarni);
    font-weight: 700;
  }

  .modal-opcije {
    display: grid;
    gap: 10px;
  }

  .modal-opcija {
    display: grid;
    grid-template-columns: 56px 1fr;
    align-items: center;
    gap: 13px;
    padding: 14px 16px;
    border: 1px solid var(--boja-plocica-obrub);
    border-radius: 8px;
    background: var(--boja-plocica);
    color: var(--boja-plocica-tekst);
    text-align: left;
    cursor: pointer;
    font: inherit;
    width: 100%;
  }

  .modal-opcija:hover,
  .modal-opcija:focus-visible {
    border-color: var(--boja-mint);
  }

  .modal-opcija img {
    width: 56px;
    height: 56px;
    object-fit: contain;
  }

  .modal-opcija span {
    display: grid;
    gap: 2px;
  }

  .modal-opcija strong {
    color: var(--boja-mint-tamni);
    font-family: var(--font-naslov);
    font-size: 19px;
  }

  .modal-opcija small {
    color: #5c554a;
    font-size: var(--tekst-sitni);
    line-height: 1.35;
  }

  @media (max-width: 999px) {
    .modal-sadrzaj {
      padding: 26px 18px 20px;
    }
    .modal-sadrzaj h2 {
      font-size: 27px;
    }
  }
</style>
