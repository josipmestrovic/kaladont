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
    <button
      type="button"
      class="obavijest-citanja-naglas-iks"
      data-testid="citanje-naglas-zatvori"
      aria-label="Zatvori obavijest"
      onclick={potvrdiRazumijevanje}
    >
      ×
    </button>
    <div class="sadrzaj-obavijesti">
      <strong>{sazetak.naslov}</strong>
      <p>{sazetak.uvod}</p>
      {#if sazetak.napomena}
        {#if sazetak.napomenaUpozorenje}
          <p class="napomena-upozorenje" role="alert">{sazetak.napomena}</p>
        {:else}
          <p>{sazetak.napomena}</p>
        {/if}
      {/if}
      <a href={poveznica} onclick={potvrdiRazumijevanje}>{sazetak.tekstPoveznice}</a>
    </div>
    <button
      type="button"
      class="obavijest-citanja-naglas-potvrda"
      onclick={potvrdiRazumijevanje}
    >{sazetak.tekstGumba}</button>
  </aside>
{/if}

<style>
  .obavijest-citanja-naglas {
    position: relative;
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 12px 40px 12px 16px;
    border: 1px solid var(--boja-zlato-obrub);
    border-radius: 8px;
    background: var(--boja-zlato-pozadina);
    color: var(--boja-zlato-tekst);
    box-shadow: var(--sjena-modal);
    box-sizing: border-box;
  }

  .sadrzaj-obavijesti {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  .sadrzaj-obavijesti p { margin: 0; font-size: 0.9rem; line-height: 1.4; }

  .napomena-upozorenje {
    display: inline-block;
    width: fit-content;
    max-width: 100%;
    margin: 2px 0;
    padding: 8px 10px;
    border: 1px solid color-mix(in srgb, var(--boja-crvena) 45%, transparent);
    border-radius: 6px;
    background: color-mix(in srgb, var(--boja-crvena) 18%, #1a100c);
    color: #ffd0c4;
    font-size: 0.9rem;
    font-weight: 700;
    line-height: 1.35;
    box-sizing: border-box;
  }

  :global(html[data-tema='svijetla']) .napomena-upozorenje {
    background: color-mix(in srgb, var(--boja-crvena) 14%, #fff8f5);
    border-color: color-mix(in srgb, var(--boja-crvena) 40%, transparent);
    color: color-mix(in srgb, var(--boja-crvena) 82%, #4a1208);
  }
  .sadrzaj-obavijesti a { width: fit-content; color: inherit; font-weight: 700; }

  .obavijest-citanja-naglas-iks {
    position: absolute;
    top: 6px;
    right: 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 4px;
    background: transparent;
    color: var(--boja-zlato-tekst);
    font-family: var(--font-tijelo);
    font-size: 22px;
    font-weight: 400;
    line-height: 1;
    cursor: pointer;
  }

  .obavijest-citanja-naglas-iks:hover {
    color: var(--boja-tekst-osnovni);
  }

  .obavijest-citanja-naglas-iks:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 2px;
  }

  .obavijest-citanja-naglas-potvrda {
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
    .obavijest-citanja-naglas-potvrda { align-self: flex-start; }
  }
</style>
