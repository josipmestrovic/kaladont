<script lang="ts">
  import { onMount } from 'svelte';
  import {
    KLJUC_POTVRDE_CITANJA,
    ishodPotvrdePoveznice,
    poveznicaUputaZaGlas,
    sazetakCitanjaNaglas,
  } from '$lib/citanje-naglas-obavijest.js';
  import { glasUkljucen, govornoOkruzenje as govornoOkruzenjeStore, type GovornoOkruzenje } from '$lib/glasovni-manager.js';

  let ukljuceno = $state(false);
  let potvrdeno = $state(false);
  let prethodnoUkljuceno = false;
  let govornoOkruzenje = $state<GovornoOkruzenje>({
    provjereno: false,
    podrzavaSintezu: false,
    platforma: 'nepoznat sustav',
    jeziciPreglednika: [],
    jeziciGlasova: [],
    hrvatskiGlas: false,
  });

  const prikaziObavijest = $derived(ukljuceno && govornoOkruzenje.provjereno && !potvrdeno);
  const sazetak = $derived(sazetakCitanjaNaglas(govornoOkruzenje));
  const poveznica = $derived(poveznicaUputaZaGlas(govornoOkruzenje.platforma));

  function procitajPotvrdu(): boolean {
    try {
      return window.localStorage.getItem(KLJUC_POTVRDE_CITANJA) === 'true';
    } catch {
      return false;
    }
  }

  function potvrdiRazumijevanje(): void {
    const ishod = ishodPotvrdePoveznice({
      platforma: govornoOkruzenje.platforma,
      glasUkljucen: ukljuceno,
      dohvatiPohranu: () => window.localStorage,
    });
    potvrdeno = ishod.zatvoriPopup;
  }

  onMount(() => {
    const odjavaGovora = glasUkljucen.subscribe((vrijednost) => {
      ukljuceno = vrijednost;
      if (!vrijednost) {
        if (prethodnoUkljuceno) {
          potvrdeno = false;
          try {
            window.localStorage.removeItem(KLJUC_POTVRDE_CITANJA);
          } catch {
            // Upozorenje se ponovno prikazuje i bez dostupne lokalne pohrane.
          }
        }
      } else {
        potvrdeno = procitajPotvrdu();
      }
      prethodnoUkljuceno = vrijednost;
    });
    const odjavaOkruzenja = govornoOkruzenjeStore.subscribe((vrijednost) => {
      govornoOkruzenje = vrijednost;
    });

    return () => {
      odjavaGovora();
      odjavaOkruzenja();
    };
  });
</script>

{#if prikaziObavijest}
  <aside class="obavijest-citanja-naglas" role="status" aria-live="polite" aria-atomic="true">
    <div class="sadrzaj-obavijesti">
      <strong>{sazetak.naslov}</strong>
      <p>{sazetak.uvod}</p>
      {#if sazetak.napomena}
        <p>{sazetak.napomena}</p>
      {/if}
      <a href={poveznica} onclick={potvrdiRazumijevanje}>{sazetak.tekstPoveznice}</a>
    </div>
    <button type="button" onclick={potvrdiRazumijevanje}>{sazetak.tekstGumba}</button>
  </aside>
{/if}

<style>
  .obavijest-citanja-naglas {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 12px 16px;
    border: 1px solid var(--boja-zlato-obrub);
    border-radius: 8px;
    background: var(--boja-zlato-pozadina);
    color: var(--boja-zlato-tekst);
    box-shadow: var(--sjena-modal);
  }

  .sadrzaj-obavijesti {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  .sadrzaj-obavijesti p { margin: 0; font-size: 0.9rem; line-height: 1.4; }
  .sadrzaj-obavijesti a { width: fit-content; color: inherit; font-weight: 700; }

  .obavijest-citanja-naglas button {
    flex: 0 0 auto;
    padding: 7px 12px;
    border: 1px solid var(--boja-cta-pozadina);
    border-radius: 6px;
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font: inherit;
    cursor: pointer;
  }

  @media (max-width: 999px) {
    .obavijest-citanja-naglas { align-items: flex-start; flex-direction: column; }
    .obavijest-citanja-naglas button { align-self: flex-start; }
  }
</style>
