<script lang="ts">
  import { dohvatiEfemerniToast, zatvoriEfemerniToast } from '$lib/efemerni-toastovi.svelte.js';

  const stanje = dohvatiEfemerniToast();
</script>

{#if stanje.poruka}
  <aside class="efemerni-toast" role="status" aria-live="polite" data-testid="efemerni-toast">
    <strong>{stanje.poruka}</strong>
    <button type="button" class="zatvori" aria-label="Zatvori obavijest" onclick={zatvoriEfemerniToast}>×</button>
  </aside>
{/if}

<style>
  .efemerni-toast {
    position: fixed;
    top: max(12px, env(safe-area-inset-top, 0px));
    left: 50%;
    transform: translateX(-50%);
    z-index: 1040;
    display: flex;
    width: min(520px, calc(100vw - 24px));
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 12px 44px 12px 16px;
    border: 2px solid var(--boja-uspjeh-tekst);
    border-radius: 10px;
    background: var(--boja-uspjeh-pozadina);
    color: var(--boja-uspjeh-tekst);
    box-shadow: var(--sjena-modal);
  }

  .efemerni-toast strong {
    font-weight: 700;
    font-size: 1rem;
    line-height: 1.35;
  }

  .efemerni-toast button.zatvori {
    position: absolute;
    top: 8px;
    right: 8px;
    display: grid;
    width: 28px;
    height: 28px;
    place-items: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: inherit;
    font-size: 22px;
    line-height: 1;
    cursor: pointer;
  }

  @media (max-width: 999px) {
    .efemerni-toast {
      top: auto;
      bottom: max(12px, env(safe-area-inset-bottom, 0px));
    }
  }
</style>
