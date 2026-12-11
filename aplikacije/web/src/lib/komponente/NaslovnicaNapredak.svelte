<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { dohvatiAuthKonfiguraciju, zapocniGoogleAutentikaciju } from '$lib/auth-klijent.js';
  import { izracunajPrikazXp } from '$lib/naslovnica-napredak.js';
  import { stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';
  import Avatar from './Avatar.svelte';
  import NaslovnicaObavijesti from './NaslovnicaObavijesti.svelte';

  const prikaz = $derived(izracunajPrikazXp(stanjeProfila.profil, stanjeProfila.status));
  const profil = $derived(stanjeProfila.profil);
  const jeGostProfil = $derived(profil?.vrsta === 'gost');
  /** CTA tek kad je snapshot pouzdano učitan — bez SSR/hidratacijskog bljeska. */
  const prikaziGostCta = $derived(stanjeProfila.status === 'spreman' && jeGostProfil);
  const prikaziAvatar = $derived(stanjeProfila.status === 'spreman' && profil !== null);
  const nadimak = $derived(
    jeGostProfil ? 'Gost' : (profil?.nadimak?.trim() || 'Moj napredak'),
  );
  const ariaProfil = $derived(
    prikaz.vrsta === 'napredak'
      ? `${nadimak}, ${prikaz.rang}, razina ${prikaz.razina}`
      : prikaz.natpis,
  );
  const linkNaProfil = $derived(stanjeProfila.status === 'spreman' && !jeGostProfil);
  /** Desktop raspored za registrirane — neovisno o broju dostignuća. */
  const prikaziRegistriranRaspored = $derived(linkNaProfil);
  const ucitavaProfil = $derived(
    stanjeProfila.status === 'prazno' || stanjeProfila.status === 'ucitavanje',
  );
  const KLJUC_GOST_REZERVE = 'kaladont-naslovnica-gost';
  let gostRezerva = $state(false);
  let googleUTijeku = $state(false);

  async function pokreniGoogle(): Promise<void> {
    if (googleUTijeku) return;
    googleUTijeku = true;
    zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'naslovnica', metoda: 'google' });
    try {
      const konfig = await dohvatiAuthKonfiguraciju();
      if (
        !konfig.googleAuthOmogucen
        || !konfig.googleNovaRegistracijaOmogucena
        || konfig.emailOnboardingOmogucen
      ) {
        // S uključenim onboardingom pristanka nema na naslovnici — vodi na /registracija.
        googleUTijeku = false;
        void goto('/registracija');
        return;
      }
      const adresa = await zapocniGoogleAutentikaciju({
        namjera: 'registracija',
        povratniPut: '/',
      });
      window.location.assign(adresa);
    } catch {
      googleUTijeku = false;
      void goto('/registracija');
    }
  }

  onMount(() => {
    if (typeof sessionStorage === 'undefined') return;
    if (stanjeProfila.status === 'spreman') return;
    gostRezerva = sessionStorage.getItem(KLJUC_GOST_REZERVE) === '1';
  });

  $effect(() => {
    if (typeof sessionStorage === 'undefined') return;
    if (stanjeProfila.status === 'spreman') {
      sessionStorage.setItem(KLJUC_GOST_REZERVE, jeGostProfil ? '1' : '0');
      gostRezerva = false;
      return;
    }
    gostRezerva = sessionStorage.getItem(KLJUC_GOST_REZERVE) === '1';
  });
</script>

<div
  class="naslovnica-napredak-omotac"
  class:naslovnica-napredak-omotac--gost={prikaziGostCta || gostRezerva}
  class:naslovnica-napredak-omotac--registriran={prikaziRegistriranRaspored}
>
  {#if linkNaProfil}
    <a
      href="/profil"
      class="naslovnica-napredak"
      data-testid="naslovnica-napredak"
      aria-label={ariaProfil}
      onclick={() =>
        zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'profil', izvor: 'naslovnica' })}
    >
      {@render sadrzajNapretka()}
    </a>
  {:else}
    <div
      class="naslovnica-napredak naslovnica-napredak--staticki"
      data-testid="naslovnica-napredak"
      aria-label={ariaProfil}
    >
      {@render sadrzajNapretka()}
    </div>
  {/if}

  {#if prikaziRegistriranRaspored}
    <div class="naslovnica-obavijesti-slot">
      <NaslovnicaObavijesti />
    </div>
  {/if}

  {#if prikaziGostCta || gostRezerva}
    <div
      class="naslovnica-gost-cta"
      class:naslovnica-gost-cta--rezerva={gostRezerva && !prikaziGostCta}
      data-testid={prikaziGostCta ? 'naslovnica-gost-cta' : undefined}
      aria-hidden={gostRezerva && !prikaziGostCta ? true : undefined}
    >
      <p class="gost-naslov">Sačuvaj svoj napredak</p>
      <div class="gost-akcije">
        <button
          type="button"
          class="gost-google"
          data-testid="naslovnica-gost-google"
          disabled={googleUTijeku}
          onclick={() => void pokreniGoogle()}
        >
          <svg class="gost-google-logo" aria-hidden="true" viewBox="0 0 18 18" width="18" height="18">
            <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z" />
            <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z" />
            <path fill="#FBBC05" d="M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.347 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z" />
            <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" />
          </svg>
          <span>{googleUTijeku ? 'Otvaram Google…' : 'Nastavi s Googleom'}</span>
        </button>
        <a
          class="gost-email"
          href="/registracija"
          data-testid="naslovnica-gost-registracija"
          onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'naslovnica' })}
        >
          Registriraj se e-mailom
        </a>
      </div>
      <p class="naslovnica-gost-prijava">
        Već imaš račun?
        <a
          href="/prijava"
          data-testid="naslovnica-gost-prijava"
          onclick={() => zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'naslovnica' })}
        >Prijavi se</a>
      </p>
    </div>
  {/if}
</div>

{#snippet sadrzajNapretka()}
  {#if prikaziAvatar && profil}
    <span class="naslovnica-napredak__avatar" aria-hidden="true">
      <Avatar
        avatarId={profil.avatarId}
        avatarConfig={profil.avatarConfig}
        avatarSlikaHash={profil.avatarSlikaHash}
        rang={profil.rang}
        gost={profil.vrsta === 'gost'}
        velicina={52}
      />
    </span>
  {:else}
    <span class="naslovnica-napredak__avatar naslovnica-napredak__avatar--rezerva" aria-hidden="true"
    ></span>
  {/if}

  <span class="naslovnica-napredak__sadrzaj">
    {#if prikaz.vrsta === 'napredak'}
      <span class="naslovnica-napredak__red">
        <span class="naslovnica-napredak__nadimak">{nadimak}</span>
        <span class="naslovnica-napredak__lvl">LVL {prikaz.razina}</span>
      </span>
      <span class="naslovnica-napredak__rang">{prikaz.rang}</span>
      {#if prikaz.maksimalna}
        <span
          class="naslovnica-napredak__traka"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={100}
          aria-label="Maksimalna razina"
        >
          <span style="width: 100%"></span>
        </span>
        <span class="naslovnica-napredak__xp">Maksimalna razina</span>
      {:else if prikaz.doIduceTekst !== null && prikaz.postotak !== null}
        <span
          class="naslovnica-napredak__traka"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(prikaz.postotak)}
          aria-label={`Napredak do sljedeće razine: ${prikaz.uRaziniTekst} od ${prikaz.doIduceTekst} XP`}
        >
          <span style={`width: ${prikaz.postotak}%`}></span>
        </span>
        <span class="naslovnica-napredak__xp"
          >{prikaz.uRaziniTekst} / {prikaz.doIduceTekst} XP</span
        >
      {/if}
    {:else if ucitavaProfil}
      <span class="naslovnica-napredak__red" aria-hidden="true">
        <span class="naslovnica-napredak__nadimak naslovnica-napredak__kostur">Moj napredak</span>
        <span class="naslovnica-napredak__lvl naslovnica-napredak__kostur">LVL 00</span>
      </span>
      <span class="naslovnica-napredak__rang naslovnica-napredak__kostur">Piskaralo</span>
      <span class="naslovnica-napredak__traka naslovnica-napredak__traka--prazna"></span>
      <span class="naslovnica-napredak__xp naslovnica-napredak__kostur">0 / 0 XP</span>
    {:else}
      <span class="naslovnica-napredak__nadimak naslovnica-napredak__nadimak--neutralan"
        >{prikaz.natpis}</span
      >
      <span class="naslovnica-napredak__traka naslovnica-napredak__traka--prazna" aria-hidden="true"
      ></span>
    {/if}
  </span>
{/snippet}

<style>
  .naslovnica-napredak-omotac {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
    width: 100%;
    max-width: 100%;
    margin: 0;
    padding: 12px 14px;
    border-radius: 12px;
    /* Tamniji mint od pozadine — bez krem/bijele pločice. */
    background: var(--boja-povrsina);
    border: 1px solid color-mix(in srgb, #fff 14%, transparent);
    min-height: 0;
    box-sizing: border-box;
  }

  :global(html[data-tema='svijetla']) .naslovnica-napredak-omotac {
    background: color-mix(in srgb, var(--boja-mint) 7%, transparent);
    border-color: color-mix(in srgb, var(--boja-mint) 26%, transparent);
  }

  .naslovnica-napredak-omotac--gost {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
    padding-bottom: 20px;
  }

  .naslovnica-napredak-omotac--gost .naslovnica-napredak__sadrzaj {
    align-self: stretch;
    width: 100%;
  }

  .naslovnica-napredak-omotac--gost .naslovnica-napredak__nadimak {
    flex: 0 1 auto;
  }

  .naslovnica-napredak-omotac--gost .naslovnica-napredak__traka {
    align-self: stretch;
    width: 100%;
  }

  .naslovnica-napredak {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-width: 0;
    padding: 0;
    color: var(--boja-tekst-sekundarni);
    text-decoration: none;
    text-align: left;
  }

  .naslovnica-napredak--staticki {
    cursor: default;
  }

  .naslovnica-napredak-omotac--gost .naslovnica-napredak {
    flex: 1 1 200px;
    width: auto;
    min-width: 0;
  }

  a.naslovnica-napredak:hover {
    color: var(--boja-akcent-tekst);
  }

  a.naslovnica-napredak:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 3px;
    border-radius: 8px;
  }

  .naslovnica-napredak__avatar {
    flex: 0 0 auto;
    display: inline-flex;
    width: 48px;
    height: 48px;
  }

  .naslovnica-napredak__avatar--rezerva {
    border-radius: 50%;
    background: color-mix(in srgb, var(--boja-tekst-sekundarni) 18%, transparent);
  }

  .naslovnica-napredak__avatar :global(.avatar) {
    width: 48px !important;
    height: 48px !important;
  }

  .naslovnica-napredak__sadrzaj {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .naslovnica-napredak__red {
    display: flex;
    flex-wrap: nowrap;
    align-items: baseline;
    justify-content: flex-start;
    gap: 8px;
    min-width: 0;
  }

  .naslovnica-napredak__nadimak {
    margin: 0;
    min-width: 0;
    flex: 1 1 auto;
    color: var(--boja-tekst-osnovni);
    font-family: var(--font-naslov);
    /* Mobitel: ime 20, ostalo 16 / min 14. Desktop override ispod. */
    font-size: 20px;
    font-weight: 700;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .naslovnica-napredak__kostur,
  .naslovnica-gost-cta--rezerva {
    visibility: hidden;
  }

  .naslovnica-napredak__nadimak--neutralan {
    color: var(--boja-tekst-sekundarni);
    white-space: normal;
    overflow: visible;
    text-overflow: unset;
  }

  .naslovnica-napredak__lvl {
    flex: 0 0 auto;
    color: var(--boja-zuta-krema);
    font-family: var(--font-naslov);
    font-size: 16px;
    font-weight: 700;
    line-height: 1.2;
  }

  .naslovnica-napredak__rang {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-family: var(--font-tijelo);
    font-size: 16px;
    font-weight: 500;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .naslovnica-napredak__traka {
    display: block;
    width: 100%;
    min-width: 0;
    height: 8px;
    overflow: hidden;
    border-radius: var(--radijus-pill);
    background: color-mix(in srgb, var(--boja-tekst-sekundarni) 28%, transparent);
  }

  .naslovnica-napredak__traka--prazna {
    visibility: hidden;
  }

  .naslovnica-napredak__traka > span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--boja-zuta-krema);
  }

  .naslovnica-napredak__xp {
    margin: 0;
    align-self: flex-start;
    font-family: var(--font-tijelo);
    font-size: 14px;
    line-height: 1.2;
    text-align: left;
  }

  .naslovnica-obavijesti-slot {
    display: none;
  }

  .naslovnica-gost-cta {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    flex: 0 1 auto;
    min-width: 0;
    max-width: 100%;
    text-align: center;
  }

  .gost-naslov {
    margin: 6px 0 2px;
    color: var(--boja-tekst-osnovni);
    font-family: var(--font-naslov);
    font-size: 22px;
    font-weight: 700;
    line-height: 1.2;
  }

  .gost-akcije {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
  }

  .gost-google,
  .gost-email {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 46px;
    padding: 10px 18px;
    border-radius: var(--radijus-kontrola);
    font-family: var(--font-tijelo);
    font-size: 16px;
    font-weight: 700;
    line-height: 1.2;
    text-decoration: none;
    box-sizing: border-box;
  }

  .gost-google {
    border: 0;
    background: var(--boja-krem);
    color: #1a1815;
    cursor: pointer;
  }

  .gost-google:disabled {
    cursor: progress;
    opacity: 0.7;
  }

  .gost-google:focus-visible,
  .gost-email:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 2px;
  }

  .gost-google-logo {
    display: block;
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
  }

  .gost-email {
    border: 1.5px solid var(--boja-zuta-krema);
    background: transparent;
    color: var(--boja-zuta-krema);
  }


  .naslovnica-gost-prijava {
    margin: 4px 0 0;
    padding: 4px 4px 2px;
    color: var(--boja-tekst-sekundarni);
    font-family: var(--font-tijelo);
    font-size: 16px;
    font-weight: 500;
    line-height: 1.3;
  }

  .naslovnica-gost-prijava a {
    display: inline-block;
    margin: -6px -4px;
    padding: 8px 6px;
    color: var(--boja-zuta-krema);
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .naslovnica-gost-prijava a:hover {
    color: var(--boja-akcent-tekst);
  }

  .naslovnica-gost-prijava a:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 2px;
    border-radius: 4px;
  }

  @media (min-width: 1000px) {
    .naslovnica-napredak-omotac {
      align-items: stretch;
      width: 100%;
      max-width: 100%;
      margin: 0;
      padding: 14px 16px;
    }

    .naslovnica-napredak-omotac--gost {
      flex-wrap: nowrap;
      align-items: center;
      justify-content: flex-start;
      width: 100%;
      max-width: 100%;
      gap: 0;
    }

    .naslovnica-napredak-omotac--registriran {
      flex-direction: row;
      flex-wrap: nowrap;
      align-items: center;
      justify-content: flex-start;
      gap: 0;
    }

    .naslovnica-napredak-omotac--registriran .naslovnica-napredak {
      flex: 0 0 30%;
      width: 30%;
      max-width: 30%;
      box-sizing: border-box;
      padding-right: 16px;
      justify-content: flex-start;
    }

    .naslovnica-obavijesti-slot {
      display: block;
      flex: 0 0 70%;
      width: 70%;
      max-width: 70%;
      min-width: 0;
      box-sizing: border-box;
    }

    .naslovnica-napredak-omotac--gost .naslovnica-napredak {
      flex: 0 0 30%;
      width: 30%;
      max-width: 30%;
      box-sizing: border-box;
      padding-right: 16px;
      justify-content: flex-start;
    }

    .naslovnica-napredak__nadimak {
      font-size: 22px;
    }

    .naslovnica-napredak__lvl {
      font-size: 18px;
    }

    .naslovnica-napredak__rang {
      font-size: 18px;
    }

    .naslovnica-napredak__xp {
      font-size: 16px;
    }

    .naslovnica-napredak__sadrzaj {
      min-width: 0;
      width: 100%;
      max-width: none;
    }

    .naslovnica-napredak__traka {
      min-width: 0;
      width: 100%;
      max-width: none;
      height: 9px;
    }

    .naslovnica-napredak__avatar,
    .naslovnica-napredak__avatar :global(.avatar) {
      width: 52px !important;
      height: 52px !important;
    }

    .naslovnica-gost-cta {
      flex: 0 0 70%;
      width: 70%;
      max-width: 70%;
      align-items: stretch;
      gap: 12px;
      box-sizing: border-box;
      padding-left: 24px;
      border-left: 1px solid color-mix(in srgb, #fff 16%, transparent);
    }

    .gost-akcije {
      flex-direction: row;
      align-items: stretch;
    }

    .gost-google {
      flex: 1.5 1 auto;
    }

    .gost-email {
      flex: 1 1 auto;
    }

    :global(html[data-tema='svijetla']) .naslovnica-gost-cta {
      border-left-color: color-mix(in srgb, var(--boja-mint) 28%, transparent);
    }
  }

  @media (max-width: 999px) {
    .naslovnica-napredak-omotac--gost {
      flex-direction: column;
      flex-wrap: nowrap;
      align-items: stretch;
      justify-content: flex-start;
      width: 100%;
      max-width: 100%;
      gap: 18px;
      padding-bottom: 20px;
    }

    .naslovnica-napredak-omotac--gost .naslovnica-napredak {
      flex: 0 1 auto;
      width: 100%;
      justify-content: flex-start;
    }

    .naslovnica-gost-cta {
      align-items: center;
      gap: 12px;
      width: 100%;
      padding-top: 12px;
      border-top: 1px solid color-mix(in srgb, #fff 16%, transparent);
      text-align: center;
    }

    .naslovnica-gost-prijava {
      text-align: center;
    }
  }

  :global(html[data-font-disleksiju]) .naslovnica-napredak__nadimak {
    line-height: 1.3;
  }

  :global(html[data-tema='svijetla']) .naslovnica-napredak__lvl {
    color: color-mix(in srgb, var(--boja-akcent-tekst) 90%, #8a6a00);
  }

  :global(html[data-tema='svijetla']) .gost-email,
  :global(html[data-tema='svijetla']) .naslovnica-gost-prijava a {
    color: var(--boja-isticanje-tekst);
    border-color: var(--boja-isticanje-tekst);
  }
</style>
