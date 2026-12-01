<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { afterNavigate } from '$app/navigation';
  import { Check, Cpu, Play, Users } from 'lucide-svelte';
  import {
    NAZIVI_PROFILA_BOTA,
    PROFILI_BOTA_IZAZOVA,
    ZADANI_PROFIL_TRENINGA,
    type ProfilBotaIzazova,
  } from 'zajednicko';
  import { aktivirajAudio, zagrijGameplayZvukove } from '$lib/audio-manager.js';
  import { pokreniJednokratniUlaz } from '$lib/animacije/jednokratni-ulaz.js';
  import { preloadKodaRutePartije } from '$lib/navigacija-partija.js';
  import { dohvatiSocket } from '$lib/socket.js';
  import { dohvatiStanjeIgre, pokreniSlusateljeIgre } from '$lib/stanje-igre.svelte.js';
  import {
    stvoriPokretanjeTreninga,
    type TreningSocket,
  } from '$lib/trening-pokretanje.js';

  const OPCIJE_BOTOVA = [
    { broj: 1 as const, naziv: '1 bot' },
    { broj: 2 as const, naziv: '2 bota' },
    { broj: 3 as const, naziv: '3 bota' },
  ];

  const igra = dohvatiStanjeIgre();
  let profil = $state<ProfilBotaIzazova>(ZADANI_PROFIL_TRENINGA);
  let brojBotova = $state<1 | 2 | 3>(OPCIJE_BOTOVA[0]!.broj);
  let pokretanjeUTijeku = $state(false);
  let poruka = $state<string | null>(null);
  let uvodEl: HTMLElement | undefined = $state();
  let tezinaEl: HTMLElement | undefined = $state();
  let botoviEl: HTMLElement | undefined = $state();
  let akcijeEl: HTMLElement | undefined = $state();
  let ocistiUlaze: Array<() => void> = [];
  let ulazPotrosen = false;

  const kontroler = stvoriPokretanjeTreninga({
    dohvatiSocket: () => dohvatiSocket() as unknown as TreningSocket,
    dohvatiPartijaId: () => igra.partijaId,
    dohvatiKontekst: () => igra.kontekst,
    dohvatiPocetakPartijeIso: () => igra.pocetakPartijeIso,
    onPending: (pending) => {
      pokretanjeUTijeku = pending;
    },
    onPoruka: (nova) => {
      poruka = nova;
    },
  });

  function zapocni() {
    if (pokretanjeUTijeku) return;
    zagrijGameplayZvukove();
    aktivirajAudio();
    kontroler.zapocni({
      profileId: profil,
      brojRacunala: brojBotova,
      izvor: 'trening',
      // Trajna setup ruta — ne replaceState (Back ostaje na /trening).
      replaceState: false,
    });
  }

  function odaberiProfil(p: ProfilBotaIzazova) {
    if (pokretanjeUTijeku) return;
    profil = p;
  }

  function odaberiBotove(broj: 1 | 2 | 3) {
    if (pokretanjeUTijeku) return;
    brojBotova = broj;
  }

  function ocistiSveUlaze() {
    for (const ocisti of ocistiUlaze) ocisti();
    ocistiUlaze = [];
  }

  async function pokreniUlazTreninga() {
    if (ulazPotrosen || pokretanjeUTijeku) return;
    ulazPotrosen = true;
    await tick();
    ocistiSveUlaze();

    if (uvodEl) {
      ocistiUlaze.push(
        pokreniJednokratniUlaz(uvodEl, {
          klasa: 'animacija-ulaz',
          imeAnimacije: 'animacija-ulaz-kf',
        }),
      );
    }
    if (tezinaEl) {
      tezinaEl.style.setProperty('--anim-indeks', '1');
      ocistiUlaze.push(
        pokreniJednokratniUlaz(tezinaEl, {
          klasa: 'animacija-fade-stagger',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    }
    if (botoviEl) {
      botoviEl.style.setProperty('--anim-indeks', '2');
      ocistiUlaze.push(
        pokreniJednokratniUlaz(botoviEl, {
          klasa: 'animacija-fade-stagger',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    }
    if (akcijeEl) {
      akcijeEl.style.setProperty('--anim-indeks', '3');
      ocistiUlaze.push(
        pokreniJednokratniUlaz(akcijeEl, {
          klasa: 'animacija-fade-stagger',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    }
  }

  afterNavigate(({ from, to }) => {
    if (!from || !to || to.url.pathname !== '/trening') return;
    void pokreniUlazTreninga();
  });

  onMount(() => {
    preloadKodaRutePartije();
    zagrijGameplayZvukove();
    pokreniSlusateljeIgre();
    return kontroler.pretplatiSocket();
  });

  onDestroy(() => {
    ocistiSveUlaze();
    // Uspješan prijelaz: ne otkazuj gotovo/u_tijeku goto istog pokušaja.
    kontroler.odustani({ otkaziNavigaciju: !kontroler.jePrijelazPokrenut() });
  });
</script>

<svelte:head>
  <title>Trening | Kaladont</title>
</svelte:head>

<main class="trening-setup" data-testid="trening-setup">
  <header class="uvod" bind:this={uvodEl}>
    <h1 class="page-title">Trening</h1>
    <p class="podnaslov">Odaberi težinu i broj botova. Pobjeda donosi XP: Početnik 20/30/40 · Iskusni 50/75/100 · Majstor 100/150/200 · Velemajstor 200/300/400 (1/2/3 bota).</p>
  </header>

  <div class="postavke" aria-busy={pokretanjeUTijeku}>
    <section class="grupa" aria-labelledby="naslov-tezina" bind:this={tezinaEl}>
      <div class="grupa-glava">
        <span class="grupa-ikona" aria-hidden="true">
          <Cpu size={22} strokeWidth={2.2} />
        </span>
        <h2 id="naslov-tezina">Težina bota</h2>
      </div>

      <div class="opcije-gumbi" role="radiogroup" aria-label="Težina bota">
        {#each PROFILI_BOTA_IZAZOVA as p (p)}
          <button
            type="button"
            class="odabir-gumb animacija-pritisak"
            class:odabran={profil === p}
            role="radio"
            aria-checked={profil === p}
            onclick={() => odaberiProfil(p)}
          >
            {#if profil === p}
              <Check size={16} strokeWidth={2.6} aria-hidden="true" />
            {/if}
            {NAZIVI_PROFILA_BOTA[p]}
          </button>
        {/each}
      </div>
    </section>

    <section class="grupa" aria-labelledby="naslov-botovi" bind:this={botoviEl}>
      <div class="grupa-glava">
        <span class="grupa-ikona" aria-hidden="true">
          <Users size={22} strokeWidth={2.2} />
        </span>
        <h2 id="naslov-botovi">Broj botova</h2>
      </div>

      <div class="opcije-gumbi opcije-gumbi--botovi" role="radiogroup" aria-label="Broj botova">
        {#each OPCIJE_BOTOVA as opcija (opcija.broj)}
          <button
            type="button"
            class="odabir-gumb animacija-pritisak"
            class:odabran={brojBotova === opcija.broj}
            role="radio"
            aria-checked={brojBotova === opcija.broj}
            onclick={() => odaberiBotove(opcija.broj)}
          >
            {#if brojBotova === opcija.broj}
              <Check size={16} strokeWidth={2.6} aria-hidden="true" />
            {/if}
            {opcija.naziv}
          </button>
        {/each}
      </div>
    </section>

    <section class="akcije" bind:this={akcijeEl}>
      <button
        type="button"
        class="glavni-gumb animacija-pritisak"
        data-testid="trening-zapocni"
        onclick={zapocni}
      >
        <Play size={18} strokeWidth={2.6} aria-hidden="true" />
        Pokreni trening
      </button>
      <a class="sporedni-gumb animacija-pritisak" href="/">Povratak</a>
    </section>

    {#if poruka}
      <p class="poruka" role="alert" data-testid="trening-greska">{poruka}</p>
    {/if}
  </div>
</main>

<style>
  .trening-setup {
    width: 100%;
    max-width: none;
    margin: 0;
    padding: 20px 0 48px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .uvod {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .podnaslov {
    margin: 0;
    max-width: 42rem;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
    line-height: 1.45;
  }

  .postavke {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .grupa {
    background: var(--boja-povrsina);
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica);
    padding: 18px;
    box-shadow: var(--sjena-suptilna);
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .grupa-glava {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .grupa h2 {
    font-family: var(--font-naslov);
    font-size: clamp(18px, 2.4vw, 22px);
    margin: 0;
    line-height: 1.2;
  }

  .grupa-ikona {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    flex: 0 0 auto;
    border-radius: 10px;
    background: color-mix(in srgb, var(--boja-isticanje-slova) 22%, transparent);
    color: var(--boja-isticanje-tekst);
  }

  .opcije-gumbi {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 8px;
  }

  .opcije-gumbi--botovi {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .odabir-gumb {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    padding: 10px 16px;
    border: 2px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-size: var(--tekst-sitni);
    font-weight: 700;
    cursor: pointer;
    text-align: center;
  }

  .odabir-gumb.odabran {
    background: var(--boja-cta-pozadina);
    border-color: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
  }

  .akcije {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
    padding-top: 4px;
  }

  .poruka {
    margin: 0;
    color: var(--boja-upozorenje, #b45309);
    font-size: var(--tekst-mali);
  }

  .glavni-gumb {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    padding: 12px 22px;
    border: none;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font: inherit;
    font-weight: 800;
    cursor: pointer;
    text-decoration: none;
  }

  .sporedni-gumb {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 10px 16px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 700;
    cursor: pointer;
    text-decoration: none;
  }

  @media (max-width: 520px) {
    .opcije-gumbi--botovi {
      grid-template-columns: 1fr;
    }
  }
</style>
