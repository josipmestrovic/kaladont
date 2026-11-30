<script lang="ts">
  import { Check, Cpu, Play, Users } from 'lucide-svelte';
  import {
    NAZIVI_PROFILA_BOTA,
    PROFILI_BOTA_IZAZOVA,
    ZADANI_PROFIL_TRENINGA,
    type ProfilBotaIzazova,
  } from 'zajednicko';
  import { putanjaZagrijavanjaBotova } from '$lib/igraj-rute.js';
  import { zagrijGameplayZvukove } from '$lib/audio-manager.js';

  const OPCIJE_BOTOVA = [
    { broj: 1 as const, naziv: '1 bot' },
    { broj: 2 as const, naziv: '2 bota' },
    { broj: 3 as const, naziv: '3 bota' },
  ];

  let profil = $state<ProfilBotaIzazova>(ZADANI_PROFIL_TRENINGA);
  let brojBotova = $state<1 | 2 | 3>(OPCIJE_BOTOVA[0]!.broj);

  const startHref = $derived(putanjaZagrijavanjaBotova(brojBotova, profil));
</script>

<svelte:head>
  <title>Trening | Kaladont</title>
</svelte:head>

<main class="trening-setup" data-testid="trening-setup">
  <header class="uvod">
    <h1 class="page-title">Trening</h1>
    <p class="podnaslov">Odaberi težinu i broj botova. Pobjeda donosi XP: Početnik 20/30/40 · Iskusni 50/75/100 · Majstor 100/150/200 · Velemajstor 200/300/400 (1/2/3 bota).</p>
  </header>

  <div class="postavke">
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
            onclick={() => (profil = p)}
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
            onclick={() => (brojBotova = opcija.broj)}
          >
            {#if brojBotova === opcija.broj}
              <Check size={16} strokeWidth={2.6} aria-hidden="true" />
            {/if}
            {opcija.naziv}
          </button>
        {/each}
      </div>
    </section>

    <section class="akcije">
      <a
        class="glavni-gumb"
        href={startHref}
        data-testid="trening-zapocni"
        onclick={() => zagrijGameplayZvukove()}
      >
        <Play size={18} strokeWidth={2.6} aria-hidden="true" />
        Pokreni trening
      </a>
      <a class="sporedni-gumb" href="/">Povratak</a>
    </section>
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

  .glavni-gumb {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 48px;
    padding: 12px 22px;
    border-radius: var(--radijus-kontrola);
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font: inherit;
    font-weight: 800;
    text-decoration: none;
  }

  .sporedni-gumb {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 10px 16px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    color: inherit;
    font-weight: 700;
    text-decoration: none;
  }

  @media (max-width: 520px) {
    .opcije-gumbi--botovi {
      grid-template-columns: 1fr;
    }
  }
</style>
