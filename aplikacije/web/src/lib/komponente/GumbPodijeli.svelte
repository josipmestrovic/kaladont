<script lang="ts">
  import { onDestroy } from 'svelte';
  import { TRAJANJE_POVRATNE_INFORMACIJE_MS, payloadUmamiDijeljenja, podijeliTekst } from '$lib/dijeljenje/indeks.js';
  import type { VrstaDijeljenja } from '$lib/dijeljenje/indeks.js';
  import { zabiljeziUmamiDogadjaj, type UmamiIzvor } from '$lib/umami.js';

  let {
    tekst,
    natpis = 'Podijeli',
    vrsta,
    izvor,
    onemogucen = false,
    kompaktan = false,
    testId = 'gumb-podijeli',
    ariaNatpis,
  }: {
    tekst: string;
    natpis?: string;
    vrsta: VrstaDijeljenja;
    izvor: UmamiIzvor;
    onemogucen?: boolean;
    kompaktan?: boolean;
    testId?: string;
    ariaNatpis?: string;
  } = $props();

  let uTijeku = $state(false);
  let povratna = $state<'podijeljeno' | 'kopirano' | 'neuspjeh' | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;

  const prikazaniNatpis = $derived(
    povratna === 'podijeljeno'
      ? 'Podijeljeno!'
      : povratna === 'kopirano'
        ? 'Kopirano!'
        : povratna === 'neuspjeh'
          ? 'Nije uspjelo'
          : natpis,
  );
  const onemogucenGumb = $derived(onemogucen || uTijeku || !tekst.trim());
  const pristupacniNatpis = $derived(ariaNatpis ?? natpis);

  function ocistiTimer() {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function zakaziReset() {
    ocistiTimer();
    timer = setTimeout(() => {
      povratna = null;
      timer = null;
    }, TRAJANJE_POVRATNE_INFORMACIJE_MS);
  }

  async function naKlik() {
    if (onemogucenGumb) return;
    uTijeku = true;
    try {
      const ishod = await podijeliTekst(tekst);
      if (ishod.status === 'otkazano') return;
      if (ishod.status === 'podijeljeno') {
        povratna = 'podijeljeno';
        zabiljeziUmamiDogadjaj('dijeljenje', payloadUmamiDijeljenja(vrsta, izvor, ishod.nacin));
        zakaziReset();
        return;
      }
      if (ishod.status === 'kopirano') {
        povratna = 'kopirano';
        zabiljeziUmamiDogadjaj('dijeljenje', payloadUmamiDijeljenja(vrsta, izvor, ishod.nacin));
        zakaziReset();
        return;
      }
      povratna = 'neuspjeh';
      zakaziReset();
    } finally {
      uTijeku = false;
    }
  }

  onDestroy(() => {
    ocistiTimer();
  });
</script>

<button
  type="button"
  class="gumb-podijeli"
  class:kompaktan
  data-testid={testId}
  aria-label={pristupacniNatpis}
  aria-live="polite"
  disabled={onemogucenGumb}
  onclick={() => void naKlik()}
>
  {prikazaniNatpis}
</button>

<style>
  .gumb-podijeli {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 2px solid var(--boja-obrub-jaci);
    color: var(--boja-tekst-osnovni);
    padding: 10px 24px;
    border-radius: var(--radijus-kontrola);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }

  .gumb-podijeli:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .gumb-podijeli.kompaktan {
    padding: 8px 14px;
    font-size: var(--tekst-sitni);
  }
</style>
