<script lang="ts">
  import { untrack } from 'svelte';
  import { apiUrl } from '$lib/api-url.js';
  import { osigurajAuthToken } from '$lib/identitet.js';
  import {
    kreirajProvjeruDostupnostiNadimka,
    type StatusNadimka,
  } from '$lib/nadimak-dostupnost.js';
  import {
    MAKSIMALNA_DULJINA_NADIMKA,
    MINIMALNA_DULJINA_NADIMKA,
    PORUKA_DOSTUPNOG_NADIMKA,
    PORUKA_NEVALJANOG_NADIMKA,
    PORUKA_ZAUZETOG_NADIMKA,
    UZORAK_NADIMKA,
  } from 'zajednicko';

  export type { StatusNadimka };

  let {
    vrijednost = $bindable(''),
    oznaka = 'Nadimak',
    placeholder = 'Tvoj nadimak',
    required = true,
    onStatusPromjena,
  }: {
    vrijednost?: string;
    oznaka?: string;
    placeholder?: string;
    required?: boolean;
    onStatusPromjena?: (status: StatusNadimka) => void;
  } = $props();

  let status = $state<StatusNadimka>('prazno');

  function postaviStatus(novi: StatusNadimka): void {
    const prije = untrack(() => status);
    status = novi;
    if (prije !== novi) onStatusPromjena?.(novi);
  }

  const provjera = kreirajProvjeruDostupnostiNadimka({
    onStatus: postaviStatus,
    dohvati: async (nadimak, signal) => {
      const token = await osigurajAuthToken();
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const odgovor = await fetch(
        apiUrl(`/racuni/nadimak-dostupnost?nadimak=${encodeURIComponent(nadimak)}`),
        {
          signal,
          headers: {
            accept: 'application/json',
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
        },
      );
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const tijelo = (await odgovor.json()) as { ok?: boolean; kod?: string };
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return { status: odgovor.status, kod: tijelo.kod };
    },
  });

  const porukaStatusa = $derived.by(() => {
    switch (status) {
      case 'nevaljan':
        return PORUKA_NEVALJANOG_NADIMKA;
      case 'provjera':
        return 'Provjeravam…';
      case 'dostupan':
        return PORUKA_DOSTUPNOG_NADIMKA;
      case 'zauzet':
        return PORUKA_ZAUZETOG_NADIMKA;
      case 'greska':
        return 'Provjera nije uspjela. Pokušaj ponovno.';
      default:
        return null;
    }
  });

  const klasaStatusa = $derived.by(() => {
    switch (status) {
      case 'dostupan':
        return 'status-uspjeh';
      case 'zauzet':
      case 'nevaljan':
      case 'greska':
        return 'status-greska';
      case 'provjera':
        return 'status-provjera';
      default:
        return null;
    }
  });

  $effect(() => {
    const tekst = vrijednost;
    return provjera.obradi(tekst);
  });
</script>

<div class="labela">
  {oznaka}
  <input
    type="text"
    aria-label={oznaka}
    bind:value={vrijednost}
    {placeholder}
    minlength={MINIMALNA_DULJINA_NADIMKA}
    maxlength={MAKSIMALNA_DULJINA_NADIMKA}
    pattern={UZORAK_NADIMKA.source}
    title={PORUKA_NEVALJANOG_NADIMKA}
    {required}
  />
  {#if porukaStatusa}
    <p class="status {klasaStatusa}" aria-live="polite">{porukaStatusa}</p>
  {/if}
  {#if status === 'greska'}
    <button type="button" class="retry" onclick={() => provjera.ponovi()}>
      Pokušaj ponovno
    </button>
  {/if}
</div>

<style>
  .labela {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-weight: 600;
    font-size: var(--tekst-sitni);
  }

  input {
    box-sizing: border-box;
    width: 100%;
    padding: 12px 16px;
    font-size: 18px;
    border: 2px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica);
    background: var(--boja-povrsina-3);
    color: var(--boja-tekst-osnovni);
  }

  input:focus-visible {
    outline: 2px solid var(--boja-fokus);
    outline-offset: 2px;
  }

  .status {
    margin: 0;
    font-weight: 500;
    font-size: var(--tekst-sitni);
  }

  .status-provjera {
    color: var(--boja-tekst-sekundarni);
  }

  .status-uspjeh {
    color: var(--boja-uspjeh-tekst);
  }

  .status-greska {
    color: var(--boja-poraz-tekst);
  }

  .retry {
    align-self: flex-start;
    margin: 0;
    padding: 0;
    border: none;
    background: transparent;
    color: var(--boja-tekst-naslov);
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
