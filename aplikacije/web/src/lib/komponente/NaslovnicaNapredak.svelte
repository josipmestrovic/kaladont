<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { dohvatiAuthKonfiguraciju, zapocniGoogleAutentikaciju } from '$lib/auth-klijent.js';
  import {
    dijeloviPravilaGostaZaPrikaz,
    dijeloviUvodaGostaBezXp,
    gostImaXp,
    izracunajPrikazXp,
    pravilaGostaBezXp,
    razinaRegistracijeGosta,
    tekstBlagogCtaGosta,
    tekstGostBezXpUvod,
    tekstJakogCtaGosta,
    tekstGostPravilaPokretac,
    tekstGostPravilaZatvori,
  } from '$lib/naslovnica-napredak.js';
  import { stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';
  import Avatar from './Avatar.svelte';
  import NaslovnicaObavijesti from './NaslovnicaObavijesti.svelte';

  const prikaz = $derived(izracunajPrikazXp(stanjeProfila.profil, stanjeProfila.status));
  const profil = $derived(stanjeProfila.profil);
  const jeGostProfil = $derived(profil?.vrsta === 'gost');
  const razinaCtaGosta = $derived(razinaRegistracijeGosta(profil?.odigraneJavne));
  /** CTA tek kad je snapshot pouzdano učitan — bez SSR/hidratacijskog bljeska. */
  const prikaziGostCta = $derived(
    stanjeProfila.status === 'spreman' && jeGostProfil && razinaCtaGosta !== 'nema',
  );
  /** Gost bez XP-a (0 XP): accordion pravila; bez XP trake. */
  const prikaziGostPravila = $derived(
    stanjeProfila.status === 'spreman' && jeGostProfil && !gostImaXp(profil?.iskustvo),
  );
  const prikaziBlagiCta = $derived(prikaziGostCta && razinaCtaGosta === 'blagi');
  const prikaziJakiCta = $derived(prikaziGostCta && razinaCtaGosta === 'jaki');
  const prikaziUvodRegistracije = $derived(prikaziGostPravila && prikaziJakiCta);
  const blagiCta = tekstBlagogCtaGosta();
  const skrijGostXpTraku = $derived(prikaziGostPravila);
  const pravilaGosta = pravilaGostaBezXp();
  const prikaziAvatar = $derived(stanjeProfila.status === 'spreman' && profil !== null);
  const nadimak = $derived(
    jeGostProfil ? 'Gost' : (profil?.nadimak?.trim() || 'Moj napredak'),
  );
  const ariaProfil = $derived(
    prikaziUvodRegistracije
      ? tekstGostBezXpUvod()
      : prikaz.vrsta === 'napredak'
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
  /** Accordion pravila gosta bez XP-a — skriveno dok korisnik ne klikne. */
  let gostPravilaOtvorena = $state(false);

  const idPanelGostPravila = 'naslovnica-gost-pravila-panel';

  function prebaciGostPravila(): void {
    gostPravilaOtvorena = !gostPravilaOtvorena;
  }

  async function pokreniGoogle(): Promise<void> {
    if (googleUTijeku) return;
    googleUTijeku = true;
    zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'naslovnica', metoda: 'google' });
    try {
      const konfig = await dohvatiAuthKonfiguraciju();
      if (!konfig.googleAuthOmogucen || !konfig.googleNovaRegistracijaOmogucena) {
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
      sessionStorage.setItem(
        KLJUC_GOST_REZERVE,
        jeGostProfil && razinaCtaGosta !== 'nema' ? '1' : '0',
      );
      gostRezerva = false;
      return;
    }
    gostRezerva = sessionStorage.getItem(KLJUC_GOST_REZERVE) === '1';
  });
</script>

<div
  class="naslovnica-napredak-omotac"
  class:naslovnica-napredak-omotac--gost={prikaziGostCta || gostRezerva || prikaziGostPravila}
  class:naslovnica-napredak-omotac--gost-bez-xp={prikaziGostPravila}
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
  {:else if prikaziUvodRegistracije}
    {@const uvod = dijeloviUvodaGostaBezXp()}
    <div
      class="naslovnica-napredak naslovnica-napredak--staticki"
      data-testid="naslovnica-napredak"
      aria-label={ariaProfil}
    >
      {@render avatarNapretka()}
      <div class="naslovnica-gost-bez-xp-tekst">
        <p class="naslovnica-gost-bez-xp-uvod">
          {uvod.pred}<a
            href="/registracija"
            data-testid="naslovnica-gost-bez-xp-registracija"
            onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'naslovnica' })}
          >{uvod.link}</a>{uvod.poslije}
        </p>
      </div>
    </div>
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

  {#if prikaziGostCta || gostRezerva || prikaziGostPravila}
    <div
      class="naslovnica-gost-cta"
      class:naslovnica-gost-cta--s-pravilima={prikaziGostPravila}
      class:naslovnica-gost-cta--pravila-otvorena={prikaziGostPravila && gostPravilaOtvorena}
      class:naslovnica-gost-cta--rezerva={gostRezerva && !prikaziGostCta && !prikaziGostPravila}
      data-testid={prikaziGostCta ? 'naslovnica-gost-cta' : undefined}
      aria-hidden={gostRezerva && !prikaziGostCta && !prikaziGostPravila ? true : undefined}
    >
      {#if prikaziGostPravila}
        <div
          class="naslovnica-gost-cta-sloj naslovnica-gost-cta-sloj--registracija"
          class:naslovnica-gost-cta-sloj--skriven={gostPravilaOtvorena}
          aria-hidden={gostPravilaOtvorena ? true : undefined}
        >
          {#if prikaziJakiCta}
            <p class="gost-naslov">{tekstJakogCtaGosta()}</p>
            {@render gostAkcijeRegistracije()}
          {:else if prikaziBlagiCta}
            <p class="gost-naslov">{blagiCta.naslov}</p>
            <p class="gost-blagi-tekst" data-testid="naslovnica-gost-blagi-tekst">{blagiCta.tekst}</p>
            {@render gostBlagaRegistracija()}
          {/if}
          <div class="naslovnica-gost-cta-podnozje">
            {#if prikaziGostCta}
              <p class="naslovnica-gost-prijava">
                Već imaš račun?
                <a
                  href="/prijava"
                  data-testid="naslovnica-gost-prijava"
                  onclick={() => zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'naslovnica' })}
                >Prijavi se</a>
              </p>
            {/if}
            <button
              type="button"
              class="naslovnica-gost-pravila-pokretac"
              data-testid="naslovnica-gost-pravila-pokretac"
              aria-expanded={false}
              aria-controls={idPanelGostPravila}
              onclick={prebaciGostPravila}
            >
              <span class="naslovnica-gost-pravila-pokretac-tekst">{tekstGostPravilaPokretac()}</span>
            </button>
          </div>
        </div>

        <div
          class="naslovnica-gost-cta-sloj naslovnica-gost-cta-sloj--pravila"
          class:naslovnica-gost-cta-sloj--skriven={!gostPravilaOtvorena}
          aria-hidden={!gostPravilaOtvorena ? true : undefined}
        >
          <div class="naslovnica-gost-pravila-zaglavlje">
            <button
              type="button"
              class="naslovnica-gost-pravila-pokretac naslovnica-gost-pravila-pokretac--zatvori"
              aria-expanded={true}
              aria-controls={idPanelGostPravila}
              onclick={prebaciGostPravila}
            >
              <span class="naslovnica-gost-pravila-pokretac-tekst">{tekstGostPravilaZatvori()}</span>
            </button>
            <button
              type="button"
              class="naslovnica-gost-pravila-iks"
              data-testid="naslovnica-gost-pravila-zatvori"
              aria-label="Zatvori pravila"
              onclick={prebaciGostPravila}
            >
              ×
            </button>
          </div>
          <ol
            id={idPanelGostPravila}
            class="naslovnica-gost-pravila naslovnica-gost-pravila--otvorena"
            data-testid="naslovnica-gost-pravila"
          >
            {#each pravilaGosta as pravilo, i (pravilo)}
              {@const dijelovi = dijeloviPravilaGostaZaPrikaz(pravilo)}
              <li>
                <span class="naslovnica-gost-pravilo-broj" aria-hidden="true">
                  <span>{i + 1}</span>
                </span>
                <span class="naslovnica-gost-pravilo-tekst">
                  {#if dijelovi.istaknuto}
                    {dijelovi.pred}<strong class="naslovnica-gost-pravilo-istaknuto"
                      >{dijelovi.istaknuto}</strong
                    >{dijelovi.poslije}
                  {:else}
                    {pravilo}
                  {/if}
                </span>
              </li>
            {/each}
          </ol>
        </div>
      {:else if prikaziBlagiCta}
        <p class="gost-naslov">{blagiCta.naslov}</p>
        <p class="gost-blagi-tekst" data-testid="naslovnica-gost-blagi-tekst">{blagiCta.tekst}</p>
        {@render gostBlagaRegistracija()}
        <p class="naslovnica-gost-prijava">
          Već imaš račun?
          <a
            href="/prijava"
            data-testid="naslovnica-gost-prijava"
            onclick={() => zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'naslovnica' })}
          >Prijavi se</a>
        </p>
      {:else}
        <p class="gost-naslov">{tekstJakogCtaGosta()}</p>
        {@render gostAkcijeRegistracije()}
        <p class="naslovnica-gost-prijava">
          Već imaš račun?
          <a
            href="/prijava"
            data-testid="naslovnica-gost-prijava"
            onclick={() => zabiljeziUmamiDogadjaj('prijava-klik', { izvor: 'naslovnica' })}
          >Prijavi se</a>
        </p>
      {/if}
    </div>
  {/if}
</div>

{#snippet gostBlagaRegistracija()}
  <div class="gost-akcije">
    <a
      class="gost-email"
      href="/registracija"
      data-testid="naslovnica-gost-registracija"
      onclick={() => zabiljeziUmamiDogadjaj('registracija-klik', { izvor: 'naslovnica' })}
    >
      {blagiCta.gumb}
    </a>
  </div>
{/snippet}

{#snippet gostAkcijeRegistracije()}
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
{/snippet}

{#snippet avatarNapretka()}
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
{/snippet}

{#snippet sadrzajNapretka()}
  {@render avatarNapretka()}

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
      {:else if prikaz.doIduceTekst !== null && prikaz.postotak !== null && !skrijGostXpTraku}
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

  .naslovnica-gost-bez-xp-tekst {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .naslovnica-gost-bez-xp-uvod {
    margin: 0;
    color: var(--boja-tekst-osnovni);
    font-family: var(--font-tijelo);
    font-size: 15px;
    font-weight: 500;
    line-height: 1.35;
  }

  .naslovnica-gost-bez-xp-uvod a {
    display: inline-block;
    margin: -6px -4px;
    padding: 8px 6px;
    color: var(--boja-zuta-krema);
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .naslovnica-gost-bez-xp-uvod a:hover {
    color: var(--boja-akcent-tekst);
  }

  .naslovnica-gost-bez-xp-uvod a:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 2px;
    border-radius: 4px;
  }

  /* Isti CTA kao gost s XP; jedina razlika: prijava lijevo, Pravila desno. */
  .naslovnica-gost-cta-podnozje {
    display: flex;
    flex-direction: row;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
    min-width: 0;
    margin-top: 10px;
  }

  .naslovnica-gost-cta-podnozje .naslovnica-gost-prijava {
    margin: 0;
    padding: 4px 4px 2px;
    flex: 0 1 auto;
    min-width: 0;
    text-align: left;
  }

  .naslovnica-gost-cta-podnozje .naslovnica-gost-pravila-pokretac {
    margin: 0;
    padding: 4px 4px 2px;
    flex: 0 0 auto;
    align-self: baseline;
  }

  /* Registracija drži visinu; pravila su overlay točno preko istog bloka. */
  .naslovnica-gost-cta--s-pravilima {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    width: 100%;
  }

  .naslovnica-gost-cta-sloj--registracija {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    gap: 2px;
    width: 100%;
    min-width: 0;
    text-align: center;
  }

  .naslovnica-gost-cta-sloj--registracija.naslovnica-gost-cta-sloj--skriven {
    visibility: hidden;
    pointer-events: none;
  }

  .naslovnica-gost-cta-sloj--pravila {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    gap: 12px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    /* Absolute ignorira padding roditelja — kopiraj razmak kao kod „Sačuvaj…”. */
    padding: 12px 0 0;
    text-align: left;
  }

  .naslovnica-gost-cta-sloj--pravila.naslovnica-gost-cta-sloj--skriven {
    display: none;
  }

  .naslovnica-gost-pravila-zaglavlje {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    min-width: 0;
    /* Isto kao .gost-naslov — isti razmak od gornje crte. */
    margin: 6px 0 2px;
  }

  .naslovnica-gost-pravila-iks {
    flex: 0 0 auto;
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
    color: var(--boja-tekst-sekundarni);
    font-family: var(--font-tijelo);
    font-size: 22px;
    font-weight: 400;
    line-height: 1;
    cursor: pointer;
  }

  .naslovnica-gost-pravila-iks:hover {
    color: var(--boja-tekst-osnovni);
  }

  .naslovnica-gost-pravila-iks:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 2px;
  }

  .naslovnica-gost-pravila-pokretac {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 4px 4px 2px;
    border: 0;
    background: transparent;
    /* Prati tipografiju „Prijavi se”. */
    color: var(--boja-tekst-sekundarni);
    font-family: var(--font-tijelo);
    font-size: 16px;
    font-weight: 500;
    line-height: 1.3;
    text-align: right;
    max-width: 100%;
    width: auto;
    min-width: 0;
    box-sizing: border-box;
    cursor: pointer;
  }

  .naslovnica-gost-pravila-pokretac:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 2px;
    border-radius: 4px;
  }

  .naslovnica-gost-pravila-pokretac-tekst {
    flex: 0 1 auto;
    min-width: 0;
    white-space: nowrap;
    text-align: right;
    color: var(--boja-zuta-krema);
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .naslovnica-gost-pravila {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: flex-start;
    gap: 10px;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    margin: 0;
    padding: 0;
    list-style: none;
    box-sizing: border-box;
    text-align: left;
  }

  .naslovnica-gost-pravila--otvorena {
    display: flex;
  }

  .naslovnica-gost-pravila li {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 10px;
    width: 100%;
    min-width: 0;
    margin: 0;
    text-align: left;
  }

  .naslovnica-gost-pravilo-broj {
    display: inline-grid;
    flex: 0 0 auto;
    place-items: center;
    box-sizing: border-box;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    border: 1.5px solid color-mix(in srgb, #1a3329 22%, var(--boja-zuta-krema));
    background: var(--boja-zuta-krema);
    color: #1a3329;
    box-shadow:
      0 1px 2px color-mix(in srgb, #000 20%, transparent),
      inset 0 1px 0 color-mix(in srgb, #fff 40%, transparent);
    /* Tijelo font se čisto centrira u krugu; naslovni „pluta”. */
    font-family: var(--font-tijelo);
    font-size: 0.9rem;
    font-weight: 800;
    line-height: 1;
    font-variant-numeric: tabular-nums;
  }

  .naslovnica-gost-pravilo-broj > span {
    display: block;
    line-height: 1;
  }

  .naslovnica-gost-pravilo-tekst {
    min-width: 0;
    flex: 1 1 auto;
    color: var(--boja-tekst-osnovni);
    font-family: var(--font-tijelo);
    font-size: 14px;
    font-weight: 500;
    line-height: 1.3;
    text-align: left;
  }

  .naslovnica-gost-pravilo-istaknuto {
    font-weight: 800;
    letter-spacing: 0.03em;
    color: var(--boja-zuta-krema);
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

  .gost-blagi-tekst {
    margin: 0 0 8px;
    color: var(--boja-tekst-sekundarni);
    font-family: var(--font-tijelo);
    font-size: 15px;
    font-weight: 500;
    line-height: 1.35;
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

    .naslovnica-napredak-omotac--gost-bez-xp {
      flex-direction: row;
      flex-wrap: nowrap;
      align-items: center;
      justify-content: flex-start;
      width: 100%;
      max-width: 100%;
      gap: 0;
    }

    .naslovnica-napredak-omotac--gost-bez-xp .naslovnica-napredak {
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

    .naslovnica-gost-cta-podnozje {
      margin-top: 12px;
    }

    .naslovnica-gost-cta-sloj--registracija {
      align-items: stretch;
      text-align: center;
    }

    .naslovnica-gost-cta--s-pravilima {
      text-align: center;
    }

    .naslovnica-gost-cta-sloj--pravila {
      gap: 10px;
      justify-content: flex-start;
      /* CTA ima padding-left: 24px kojeg absolute ne vidi — izravnaj uz „Sačuvaj…”. */
      padding: 2px 0 0 24px;
    }

    /* Desktop: samo × u uglu; „Zatvori pravila” sakrij, lista ide gore. */
    .naslovnica-gost-pravila-pokretac--zatvori {
      display: none;
    }

    .naslovnica-gost-pravila-zaglavlje {
      position: absolute;
      top: 0;
      right: 0;
      left: auto;
      z-index: 1;
      width: auto;
      margin: 0;
      justify-content: flex-end;
    }

    .naslovnica-gost-cta-sloj--pravila .naslovnica-gost-pravila {
      display: grid;
      grid-template-columns: max-content max-content;
      justify-content: start;
      align-items: center;
      column-gap: 28px;
      row-gap: 12px;
      width: auto;
      max-width: 100%;
      padding-top: 0;
      padding-right: 32px;
    }

    .naslovnica-gost-cta-sloj--pravila .naslovnica-gost-pravila li:nth-child(3) {
      grid-column: 1 / -1;
      width: 100%;
      max-width: 36em;
    }

    .naslovnica-gost-cta-sloj--pravila .naslovnica-gost-pravilo-tekst {
      font-size: 15px;
      line-height: 1.3;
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

    .naslovnica-napredak-omotac--gost-bez-xp {
      flex-direction: column;
      flex-wrap: nowrap;
      align-items: stretch;
      gap: 12px;
      padding-bottom: 16px;
    }

    .naslovnica-napredak-omotac--gost-bez-xp .naslovnica-napredak {
      flex: 0 1 auto;
      width: 100%;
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

    .naslovnica-gost-cta-podnozje .naslovnica-gost-prijava {
      text-align: left;
    }
  }

  :global(html[data-font-disleksiju]) .naslovnica-napredak__nadimak {
    line-height: 1.3;
  }

  :global(html[data-tema='svijetla']) .naslovnica-napredak__lvl {
    color: color-mix(in srgb, var(--boja-akcent-tekst) 90%, #8a6a00);
  }

  :global(html[data-tema='svijetla']) .gost-email,
  :global(html[data-tema='svijetla']) .naslovnica-gost-prijava a,
  :global(html[data-tema='svijetla']) .naslovnica-gost-bez-xp-uvod a,
  :global(html[data-tema='svijetla']) .naslovnica-gost-pravila-pokretac-tekst {
    color: var(--boja-isticanje-tekst);
    border-color: var(--boja-isticanje-tekst);
  }

  :global(html[data-tema='svijetla']) .naslovnica-gost-pravilo-istaknuto {
    color: var(--boja-isticanje-tekst);
  }
</style>
