<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { Check, Cpu, Play, Users } from 'lucide-svelte';
  import {
    NAZIVI_PROFILA_BOTA,
    PROFILI_BOTA_IZAZOVA,
    iskustvoPobjedeProtivBotova,
    type ProfilBotaIzazova,
  } from 'zajednicko';
  import {
    pokusajSpremitiPostavkeTreninga,
    ucitajPostavkeTreninga,
  } from '$lib/trening-postavke.js';
  import { aktivirajAudio, zagrijGameplayZvukove } from '$lib/audio-manager.js';
  import { preloadKodaRutePartije } from '$lib/navigacija-partija.js';
  import { dohvatiSocket } from '$lib/socket.js';
  import { dohvatiStanjeIgre, pokreniSlusateljeIgre } from '$lib/stanje-igre.svelte.js';
  import {
    stvoriPokretanjeTreninga,
    type TreningSocket,
  } from '$lib/trening-pokretanje.js';

  const OPCIJE_BOTOVA = [
    { broj: 1 as const, naziv: '1 bot', ikona: '/ikone/trening-broj-botova-jedan-robot.webp' },
    { broj: 2 as const, naziv: '2 bota', ikona: '/ikone/trening-broj-botova-dva-robota.webp' },
    { broj: 3 as const, naziv: '3 bota', ikona: '/ikone/trening-broj-botova-tri-robota.webp' },
  ];

  const igra = dohvatiStanjeIgre();
  let profil = $state<ProfilBotaIzazova>('iskusni');
  let brojBotova = $state<1 | 2 | 3>(1);
  let pokretanjeUTijeku = $state(false);
  let poruka = $state<string | null>(null);
  let tablicaOtvorena = $state(false);
  const bonusPobjede = $derived(iskustvoPobjedeProtivBotova(profil, brojBotova));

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
    pokusajSpremitiPostavkeTreninga(localStorage, { profil, brojBotova });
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

  onMount(() => {
    const spremljeno = ucitajPostavkeTreninga(localStorage);
    if (spremljeno) {
      profil = spremljeno.profil;
      brojBotova = spremljeno.brojBotova;
    }
    preloadKodaRutePartije();
    zagrijGameplayZvukove();
    pokreniSlusateljeIgre();
    return kontroler.pretplatiSocket();
  });

  onDestroy(() => {
    // Uspješan prijelaz: ne otkazuj gotovo/u_tijeku goto istog pokušaja.
    kontroler.odustani({ otkaziNavigaciju: !kontroler.jePrijelazPokrenut() });
  });
</script>

<svelte:head>
  <title>Trening | Kaladont</title>
</svelte:head>

<main class="trening-setup" data-testid="trening-setup">
  <header class="uvod">
    <h1 class="page-title">Trening</h1>
    <p class="podnaslov">Bonus za pobjedu: +{bonusPobjede} XP</p>
    <button
      type="button"
      class="xp-otkrivanje"
      aria-expanded={tablicaOtvorena}
      onclick={() => (tablicaOtvorena = !tablicaOtvorena)}
    >
      Sve XP nagrade
    </button>
    {#if tablicaOtvorena}
      <ul class="xp-tablica">
        {#each PROFILI_BOTA_IZAZOVA as tezina (tezina)}
          {#each [1, 2, 3] as broj (broj)}
            <li>{NAZIVI_PROFILA_BOTA[tezina]}, {broj === 1 ? '1 bot' : `${broj} bota`}: +{iskustvoPobjedeProtivBotova(tezina, broj)} XP</li>
          {/each}
        {/each}
      </ul>
    {/if}
  </header>

  <div class="postavke" aria-busy={pokretanjeUTijeku}>
    <section class="grupa" aria-labelledby="naslov-tezina">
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
            class="odabir-gumb"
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

    <section class="grupa" aria-labelledby="naslov-botovi">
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
            class="odabir-gumb"
            class:odabran={brojBotova === opcija.broj}
            role="radio"
            aria-checked={brojBotova === opcija.broj}
            aria-label={opcija.naziv}
            onclick={() => odaberiBotove(opcija.broj)}
          >
            <img src={opcija.ikona} alt="" width="56" height="56" />
          </button>
        {/each}
      </div>
    </section>

    <section class="akcije">
      <button
        type="button"
        class="glavni-gumb"
        data-testid="trening-zapocni"
        onclick={zapocni}
      >
        <Play size={18} strokeWidth={2.6} aria-hidden="true" />
        Pokreni trening
      </button>
      <a class="sporedni-gumb" href="/">Povratak</a>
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
    line-height: var(--visina-reda-naslov);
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
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }

  .opcije-gumbi--botovi {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .opcije-gumbi--botovi .odabir-gumb {
    min-height: 72px;
    padding: 8px;
  }

  .opcije-gumbi--botovi img {
    width: 56px;
    height: 56px;
    object-fit: contain;
  }

  @media (min-width: 720px) {
    .opcije-gumbi:not(.opcije-gumbi--botovi) { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  .xp-otkrivanje {
    align-self: flex-start;
    min-height: 44px;
    padding: 8px 0;
    border: 0;
    background: none;
    color: var(--boja-tekst-sekundarni);
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    cursor: pointer;
  }
  .xp-tablica {
    margin: 0;
    padding-left: 1.2rem;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-mali);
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

  @media (max-width: 719px) {
    .glavni-gumb { width: 100%; }
  }
</style>
