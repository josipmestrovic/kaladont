<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import { api } from '$lib/api.js';
  import { odlukaAplikacijskogPovratka } from '$lib/politika-povratka.js';
  import { jePartijaPoznatoZavrsena } from '$lib/zavrsene-partije.js';
  import {
    dohvatiAuthToken,
    prijediNaGostujucuSesiju,
    zapocniAuthPrijelaz,
  } from '$lib/identitet.js';
  import { osvjeziSocketIdentitet } from '$lib/socket.js';
  import {
    azurirajAvatarProfila,
    invalidirajProfil,
    osigurajProfil,
    stanjeProfila,
  } from '$lib/stanje-profila.svelte.js';
  import {
    azurirajAvatarNaslovnice,
    invalidirajNaslovnicaSazetak,
    osigurajNaslovnicaSazetak,
  } from '$lib/stanje-naslovnica.svelte.js';
  import Avatar from './Avatar.svelte';
  import SanducicIkona from './SanducicIkona.svelte';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';
  import { type AvatarConfigV1 } from 'zajednicko';

  let { prethodnaPutanja = null, mozeNaprijed = false } = $props<{ prethodnaPutanja?: string | null; mozeNaprijed?: boolean }>();
  let otvorenIzbornik = $state(false);
  let greskaOdjave = $state<string | null>(null);
  let omotIzbornika: HTMLDivElement | undefined = $state();
  const jeNaslovna = $derived($page.url.pathname === '/');
  const prikaziPovratakNaPocetnu = $derived(!jeNaslovna && prethodnaPutanja !== '/');
  const profil = $derived(stanjeProfila.profil);
  const jeGost = $derived(profil?.vrsta === 'gost');
  const jeRegistriran = $derived(profil !== null && profil.vrsta !== 'gost');
  const prikaziAdminNav = $derived(!jeNaslovna && profil?.vrsta === 'admin');

  function vratiSe() {
    const odluka = odlukaAplikacijskogPovratka({
      prethodnaPutanja,
      poznatoZavrsenaPartija: jePartijaPoznatoZavrsena,
      trenutnaPutanja: $page.url.pathname,
    });
    if (odluka === 'naslovnica') {
      void goto('/', { replaceState: true });
      return;
    }
    window.history.back();
  }

  function idiNaprijed() {
    window.history.forward();
  }

  function zatvoriIzbornik() {
    otvorenIzbornik = false;
  }

  function prebaciIzbornik() {
    otvorenIzbornik = !otvorenIzbornik;
  }

  async function odjaviSe() {
    if (!confirm('Jeste li sigurni da se želite odjaviti?')) return;
    greskaOdjave = null;
    const ocekivaniToken = dohvatiAuthToken();
    const zavrsiAuthPrijelaz = zapocniAuthPrijelaz();
    try {
      await api('/racuni/odjava', { method: 'POST' });
      zatvoriIzbornik();
      // Novi gost token prije socketa/profila — prazan Bearer ostavlja avatar/sandučic mrtvim.
      const prebaceno = await prijediNaGostujucuSesiju(ocekivaniToken);
      if (!prebaceno) throw new Error('Drugi tab promijenio je identitet. Osvježi karticu.');
      void osvjeziSocketIdentitet().catch((greska) => {
        console.error('Osvježavanje socketa nakon odjave nije uspjelo.', greska);
      });
      invalidirajProfil();
      invalidirajNaslovnicaSazetak();
      window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
      window.location.assign('/');
    } catch (greska) {
      greskaOdjave = greska instanceof Error
        ? `Odjava nije završena: ${greska.message}`
        : 'Odjava nije završena. Pokušaj ponovno.';
    } finally {
      zavrsiAuthPrijelaz();
    }
  }

  onMount(() => {
    const azurirajAvatar = (dogadaj: Event) => {
      const detalji = (dogadaj as CustomEvent<{ avatarConfig: AvatarConfigV1; avatarSlikaHash?: string | null }>).detail;
      azurirajAvatarProfila(detalji.avatarConfig, detalji.avatarSlikaHash ?? null);
      azurirajAvatarNaslovnice(detalji.avatarConfig, detalji.avatarSlikaHash ?? null);
    };
    const azurirajIdentitet = () => {
      // Uvijek invalidiraj sažetak — +page može biti unmountan izvan `/`.
      invalidirajNaslovnicaSazetak();
    };
    const naKlikIzvana = (dogadaj: MouseEvent) => {
      if (!otvorenIzbornik || !omotIzbornika) return;
      if (omotIzbornika.contains(dogadaj.target as Node)) return;
      zatvoriIzbornik();
    };
    const naTipku = (dogadaj: KeyboardEvent) => {
      if (dogadaj.key === 'Escape' && otvorenIzbornik) zatvoriIzbornik();
    };

    window.addEventListener('kaladont:avatar-promijenjen', azurirajAvatar);
    window.addEventListener('kaladont:identitet-promijenjen', azurirajIdentitet);
    document.addEventListener('click', naKlikIzvana);
    document.addEventListener('keydown', naTipku);

    // Na naslovnici dijeli GET /naslovnica/sazetak s +page; drugdje i dalje GET /profil.
    if ($page.url.pathname === '/') void osigurajNaslovnicaSazetak();
    else void osigurajProfil();

    return () => {
      window.removeEventListener('kaladont:avatar-promijenjen', azurirajAvatar);
      window.removeEventListener('kaladont:identitet-promijenjen', azurirajIdentitet);
      document.removeEventListener('click', naKlikIzvana);
      document.removeEventListener('keydown', naTipku);
    };
  });

  // Navigacija zatvara meni (npr. klik na poveznicu unutar izbornika).
  $effect(() => {
    void $page.url.pathname;
    zatvoriIzbornik();
  });
</script>

<header class="header" class:header--naslovnica={jeNaslovna}>
  <div class="header-sadrzaj">
    {#if jeNaslovna}
      <h1 id="naslov-kaladont" class="logo-naslovnica">
        <span class="ime-igre">KALADONT</span>
        <span class="vrsta-igre">online</span>
      </h1>
    {:else}
      <div class="lijeve-akcije">
        <button type="button" class="header-akcija" aria-label="Nazad" onclick={vratiSe}>
          <img class="header-ikona" src="/ikone/03-nazad.webp" alt="" aria-hidden="true" />
        </button>
        {#if prikaziPovratakNaPocetnu}
          <a href="/" class="header-akcija" aria-label="Početna">
            <img class="header-ikona" src="/ikone/04-naslovna.webp" alt="" aria-hidden="true" />
          </a>
        {/if}
        {#if mozeNaprijed}
          <button type="button" class="header-akcija" aria-label="Naprijed" onclick={idiNaprijed}>
            <img class="header-ikona" src="/ikone/05-naprijed.webp" alt="" aria-hidden="true" />
          </button>
        {/if}
      </div>
    {/if}

    <div class="desno" aria-label={jeNaslovna ? 'Profil i obavijesti' : undefined}>
      {#if profil}
          <SanducicIkona velicina={44} />
          <div class="profil-omot" bind:this={omotIzbornika}>
            <button
              type="button"
              class="profil-gumb"
              aria-label={jeNaslovna ? `Izbornik profila: ${profil.nadimak}` : 'Izbornik profila'}
              aria-haspopup="menu"
              aria-expanded={otvorenIzbornik}
              aria-controls="profil-izbornik"
              onclick={prebaciIzbornik}
            >
              <span class="header-avatar">
                <Avatar
                  avatarId={profil.avatarId}
                  avatarConfig={profil.avatarConfig}
                  avatarSlikaHash={profil.avatarSlikaHash}
                  rang={profil.rang === 'Piskaralo' ? null : profil.rang}
                  gost={jeGost}
                  velicina={50}
                />
              </span>
            </button>
            {#if otvorenIzbornik}
              <div
                id="profil-izbornik"
                class="profil-izbornik"
                role="menu"
                aria-label="Profil i račun"
              >
                <a
                  href="/profil"
                  class="profil-stavka"
                  role="menuitem"
                  onclick={() =>
                    zabiljeziUmamiDogadjaj('navigacija-klik', {
                      odrediste: 'profil',
                      izvor: 'izbornik_profila',
                    })}
                >Moj profil</a>
                {#if jeRegistriran}
                  <a
                    href="/profil/avatar"
                    class="profil-stavka"
                    role="menuitem"
                    onclick={() =>
                      zabiljeziUmamiDogadjaj('avatar-uredjivanje-otvoreno', {
                        izvor: 'izbornik_profila',
                      })}
                  >Uredi avatar</a>
                {/if}
                <a href="/postavke" class="profil-stavka" role="menuitem">Postavke</a>
                <a
                  href="/pravila-kaladonta"
                  class="profil-stavka"
                  role="menuitem"
                  data-testid="naslovnica-pravila"
                  onclick={() =>
                    zabiljeziUmamiDogadjaj('navigacija-klik', {
                      odrediste: 'pravila',
                      izvor: 'izbornik_profila',
                    })}
                >Pravila igre</a>
                <a
                  href="/blog"
                  class="profil-stavka"
                  role="menuitem"
                  data-testid="izbornik-blog"
                  onclick={() =>
                    zabiljeziUmamiDogadjaj('navigacija-klik', {
                      odrediste: 'blog',
                      izvor: 'izbornik_profila',
                    })}
                >Blog</a>
                <a
                  href="/o-igri"
                  class="profil-stavka"
                  role="menuitem"
                  data-testid="izbornik-o-igri"
                  onclick={() =>
                    zabiljeziUmamiDogadjaj('navigacija-klik', {
                      odrediste: 'o-igri',
                      izvor: 'izbornik_profila',
                    })}
                >O igri</a>
                {#if jeRegistriran}
                  <a href="/povratne-informacije" class="profil-stavka" role="menuitem">Povratne informacije</a>
                {/if}
                <div class="profil-razdjelnik" role="separator"></div>
                {#if jeGost}
                  <a
                    href="/prijava"
                    class="profil-stavka"
                    role="menuitem"
                    onclick={() =>
                      zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'izbornik_profila' })}
                  >Prijavi se</a>
                  <a
                    href="/registracija"
                    class="profil-stavka"
                    role="menuitem"
                    onclick={() =>
                      zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'izbornik_profila' })}
                  >Registriraj se</a>
                {:else if jeRegistriran}
                  <button type="button" class="profil-stavka odjava" role="menuitem" onclick={odjaviSe}>
                    Odjavi se
                  </button>
                  {#if greskaOdjave}
                    <p class="greska-odjave" role="alert">{greskaOdjave}</p>
                  {/if}
                {/if}
              </div>
            {/if}
          </div>
      {:else}
        <span class="header-rezerva-zvono" aria-hidden="true"></span>
        <span class="header-avatar header-avatar--rezerva" aria-hidden="true"></span>
      {/if}
    </div>
  </div>
</header>

{#if prikaziAdminNav}
  <nav class="admin-navigacija" aria-label="Administracija">
    <a href="/admin">Nadzor</a>
    <a href="/admin/analitika">Analitika</a>
    <a href="/admin/prijave">Prijave</a>
    <a href="/admin/rjecnik">Rječnik</a>
    <a href="/admin/najopasnije-rijeci">Najopasnije riječi</a>
    <a href="/misljenja-korisnika">Mišljenja korisnika</a>
  </nav>
{/if}

<style>
  .header {
    width: 100%;
    margin-top: 6px;
    background: transparent;
    font-family: var(--font-naslov);
    font-size: var(--tekst-baza);
  }

  /* Overlay na naslovnici — ne gura landing sadržaj dolje. */
  .header--naslovnica {
    position: absolute;
    top: 6px;
    left: 0;
    right: 0;
    z-index: 5;
    margin-top: 0;
    pointer-events: none;
  }

  .header--naslovnica .header-sadrzaj {
    pointer-events: none;
    align-items: center;
  }

  .header--naslovnica .logo-naslovnica,
  .header--naslovnica .desno {
    pointer-events: auto;
  }

  .header--naslovnica .desno {
    align-items: center;
    min-height: 44px;
  }

  .logo-naslovnica {
    margin: 0;
    min-width: 0;
    max-width: min(100%, calc(100vw - 140px));
    display: flex;
    align-items: center;
    min-height: 44px;
    color: var(--boja-tekst-osnovni);
    font-family: var(--font-naslov);
    font-size: clamp(22px, 4.2vw, 34px);
    font-weight: 800;
    line-height: 1;
    letter-spacing: 0.01em;
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (min-width: 1000px) {
    .logo-naslovnica {
      font-size: 60px;
      max-width: min(100%, calc(100vw - 160px));
    }
  }

  .logo-naslovnica .ime-igre,
  .logo-naslovnica .vrsta-igre {
    display: inline;
  }

  .logo-naslovnica .vrsta-igre {
    margin-left: 0.2em;
    font-size: 0.72em;
    font-weight: 700;
  }

  /* Uski mobitel: samo KALADONT, veći kao pravi naslov. */
  @media (max-width: 499px) {
    .logo-naslovnica {
      font-size: clamp(30px, 9vw, 40px);
      max-width: min(100%, calc(100vw - 120px));
    }

    .logo-naslovnica .vrsta-igre {
      display: none;
    }
  }

  .header-sadrzaj {
    width: 100%;
    max-width: 100%;
    margin: 0 auto;
    padding: 8px 16px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  @media (min-width: 1000px) {
    .header-sadrzaj {
      max-width: 980px;
      /* Isti desni rub avatara kao naslovnica (980 bez unutarnjeg 16px). */
      padding-inline: 0;
    }

    /* Isti horizontalni okvir kao landing (.landing padding 16px + izbornik 980px). */
    .header--naslovnica {
      padding-inline: 16px;
      box-sizing: border-box;
    }

    .header--naslovnica .header-sadrzaj {
      width: min(100%, 980px);
      max-width: 100%;
      margin-inline: auto;
      padding-inline: 0;
    }

    .header--naslovnica .logo-naslovnica {
      align-items: baseline;
      min-height: 0;
    }
  }

  .header-ikona {
    display: block;
    width: 44px;
    height: 44px;
    object-fit: contain;
    flex-shrink: 0;
  }

  .lijeve-akcije {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
  }

  .header-akcija {
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--boja-tekst-osnovni);
    text-decoration: none;
    cursor: pointer;
  }

  .header-akcija:hover,
  .header-akcija:focus-visible {
    color: var(--boja-akcent-tekst);
    text-decoration: none;
  }

  .desno {
    display: flex;
    align-items: center;
    gap: 22px;
  }

  .admin-navigacija {
    width: min(100% - 32px, 980px);
    margin: -4px auto 8px;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .admin-navigacija a {
    padding: 6px 10px;
    border: 1px solid var(--boja-akcent);
    border-radius: 6px;
    color: var(--boja-akcent);
    font-size: var(--tekst-sitni);
    font-weight: 700;
    text-decoration: none;
  }

  .profil-omot {
    position: relative;
  }

  .header-avatar {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    /* Prostor za border ranga da ga roditelj ne odreže. */
    padding: 4px;
    margin: -4px;
  }

  .header-rezerva-zvono {
    flex: 0 0 44px;
    width: 44px;
    height: 44px;
  }

  .header-avatar--rezerva {
    box-sizing: border-box;
    width: 50px;
    height: 50px;
    border-radius: 50%;
    background: color-mix(in srgb, var(--boja-tekst-sekundarni) 18%, transparent);
  }

  .profil-gumb {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
  }

  .profil-gumb:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 2px;
    border-radius: 50%;
  }

  .profil-izbornik {
    position: absolute;
    z-index: 30;
    top: calc(100% + 6px);
    right: 0;
    display: grid;
    min-width: 260px;
    width: max-content;
    gap: 2px;
    padding: 8px;
    border: 1px solid var(--boja-obrub);
    border-radius: 8px;
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-modal);
  }

  .greska-odjave {
    margin: 4px 10px 8px;
    color: var(--boja-poraz-tekst);
    font-size: var(--tekst-sitni);
    font-weight: 700;
  }

  .profil-stavka {
    display: block;
    width: 100%;
    min-height: 40px;
    padding: 8px 12px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-size: 18px;
    font-weight: 700;
    text-align: left;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
  }

  .profil-stavka:hover,
  .profil-stavka:focus-visible {
    background: var(--boja-povrsina-2);
    color: var(--boja-tekst-osnovni);
    text-decoration: none;
  }

  .profil-stavka.odjava {
    color: var(--boja-poraz-tekst);
  }

  .profil-razdjelnik {
    height: 1px;
    margin: 4px 2px;
    background: var(--boja-obrub);
  }

  @media (max-width: 999px) {
    .header-sadrzaj { padding-inline: 16px; }
    .lijeve-akcije { gap: 4px; }
    .desno { margin-left: 0; }
  }
</style>
