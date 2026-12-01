<script lang="ts">
  import { apiUrl } from '$lib/api-url.js';
  import { osigurajAuthToken } from '$lib/identitet.js';
  import {
    jeValjanNadimak,
    MAKSIMALNA_DULJINA_NADIMKA,
    MINIMALNA_DULJINA_NADIMKA,
    PORUKA_DOSTUPNOG_NADIMKA,
    PORUKA_NEVALJANOG_NADIMKA,
    PORUKA_ZAUZETOG_NADIMKA,
    UZORAK_NADIMKA,
  } from 'zajednicko';

  export type StatusNadimka = 'prazno' | 'nevaljan' | 'provjera' | 'dostupan' | 'zauzet' | 'greska';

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

  let generacijaProvjere = 0;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let abortController: AbortController | undefined;

  function postaviStatus(novi: StatusNadimka): void {
    const prije = status;
    status = novi;
    if (prije !== novi) onStatusPromjena?.(novi);
  }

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
    clearTimeout(timeoutId);
    abortController?.abort();
    abortController = undefined;

    const trimmed = tekst.trim();
    if (!trimmed) {
      postaviStatus('prazno');
      return () => {
        clearTimeout(timeoutId);
        abortController?.abort();
      };
    }

    if (!jeValjanNadimak(trimmed)) {
      postaviStatus('nevaljan');
      return () => {
        clearTimeout(timeoutId);
        abortController?.abort();
      };
    }

    postaviStatus('provjera');
    const mojaGeneracija = ++generacijaProvjere;

    timeoutId = setTimeout(() => {
      void (async () => {
        const kontroler = new AbortController();
        abortController = kontroler;
        try {
          const token = await osigurajAuthToken();
          const odgovor = await fetch(
            apiUrl(`/racuni/nadimak-dostupnost?nadimak=${encodeURIComponent(trimmed)}`),
            {
              signal: kontroler.signal,
              headers: {
                accept: 'application/json',
                ...(token ? { authorization: `Bearer ${token}` } : {}),
              },
            },
          );
          if (mojaGeneracija !== generacijaProvjere) return;

          const tijelo = (await odgovor.json()) as { ok?: boolean; kod?: string; greska?: string };
          if (!odgovor.ok || tijelo.ok === false) {
            if (odgovor.status === 409 || tijelo.kod === 'NADIMAK_ZAUZET') {
              postaviStatus('zauzet');
            } else if (odgovor.status === 400 || tijelo.kod === 'NEVALJAN_NADIMAK') {
              postaviStatus('nevaljan');
            } else {
              postaviStatus('greska');
            }
            return;
          }
          postaviStatus('dostupan');
        } catch {
          if (kontroler.signal.aborted || mojaGeneracija !== generacijaProvjere) return;
          postaviStatus('greska');
        }
      })();
    }, 400);

    return () => {
      clearTimeout(timeoutId);
      abortController?.abort();
    };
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
</style>