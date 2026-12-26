<script lang="ts">
  import { onMount } from 'svelte';
  import { Pencil } from 'lucide-svelte';
  import Avatar from '$lib/komponente/Avatar.svelte';
  import StilIgrePojasnjenje from '$lib/komponente/StilIgrePojasnjenje.svelte';
  import { type JavniDioProfila } from './tipovi.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';
  import { odigraneJavneZaTitulu, tekstNapretkaTitule } from '$lib/napredak-titule.js';
  import GumbPodijeli from '$lib/komponente/GumbPodijeli.svelte';

  let {
    profil,
    vlasnik = false,
    stilId = 'stil-igre-profil',
    tekstDijeljenja = '',
    prikaziDijeljenje = false,
  }: {
    profil: JavniDioProfila;
    vlasnik?: boolean;
    stilId?: string;
    tekstDijeljenja?: string;
    prikaziDijeljenje?: boolean;
  } = $props();

  let velicinaAvatara = $state(120);
  let uskiEkran = $state(false);
  const jeGost = $derived(!('email' in profil) ? false : !(profil as { email?: string | null }).email);
  /** Olovka prati avatar. Na mobitelu je 50% veća od tog omjera. */
  const faktorIkone = $derived(uskiEkran ? 1.5 : 1);
  const velicinaIkone = $derived(Math.round((velicinaAvatara * 36 * faktorIkone) / 160));
  const velicinaOlovke = $derived(Math.round((velicinaAvatara * 20 * faktorIkone) / 160));
  const razmakIkone = $derived(Math.max(2, Math.round((velicinaAvatara * 4) / 160)));
  const tekstTitule = $derived(
    vlasnik
      ? tekstNapretkaTitule(
          odigraneJavneZaTitulu({
            odigraneJavne: profil.odigraneJavne,
            dnkOdigrano: profil.dnk?.odigrano,
          }),
        )
      : null,
  );

  onMount(() => {
    const prilagodi = () => {
      const sirina = window.innerWidth;
      uskiEkran = sirina < 1000;
      if (sirina >= 1000) velicinaAvatara = 160;
      else if (sirina < 380) velicinaAvatara = 72;
      else velicinaAvatara = 88;
    };
    prilagodi();
    window.addEventListener('resize', prilagodi);
    return () => window.removeEventListener('resize', prilagodi);
  });
</script>

<div class="profil-zaglavlje-red">
  <div class="zaglavlje-profila">
    {#if vlasnik}
      <a
        class="avatar-uredivanje"
        href="/profil/avatar"
        aria-label="Uredi avatar"
        style:--ikona-uredi="{velicinaIkone}px"
        style:--ikona-uredi-razmak="{razmakIkone}px"
        onclick={() =>
          zabiljeziUmamiDogadjaj('avatar-uredjivanje-otvoreno', { izvor: 'profil' })}
      >
        <Avatar
          avatarId={profil.avatarId}
          avatarConfig={profil.avatarConfig}
          avatarSlikaHash={profil.avatarSlikaHash}
          rang={profil.rang === 'Piskaralo' ? null : profil.rang}
          gost={jeGost}
          velicina={velicinaAvatara}
        />
        <span class="ikona-uredi" aria-hidden="true">
          <Pencil size={velicinaOlovke} strokeWidth={2.2} />
        </span>
      </a>
    {:else}
      <div class="avatar-omotac">
        <Avatar
          avatarId={profil.avatarId}
          avatarConfig={profil.avatarConfig}
          avatarSlikaHash={profil.avatarSlikaHash}
          rang={profil.rang === 'Piskaralo' ? null : profil.rang}
          gost={false}
          velicina={velicinaAvatara}
        />
      </div>
    {/if}

    <div class="profil-identitet">
      <h1>{profil.nadimak}</h1>
      <span class="rang-oznaka">{profil.rang ?? 'Piskaralo'}</span>
      {#if tekstTitule}
        <p class="napredak-titule" data-testid="napredak-titule">{tekstTitule}</p>
      {/if}
      <div class="iskustvo-profila">
        <strong>LVL {profil.iskustvo.razina}</strong>
        {#if profil.iskustvo.doIduce === null}
          <span>MAX</span>
        {:else}
          <span>{profil.iskustvo.uRazini} / {profil.iskustvo.doIduce} XP</span>
          <div
            class="traka-iskustva"
            aria-label={`Napredak do sljedeće razine: ${profil.iskustvo.uRazini} od ${profil.iskustvo.doIduce} XP`}
          >
            <span style={`width: ${(profil.iskustvo.uRazini / profil.iskustvo.doIduce) * 100}%`}></span>
          </div>
          <small>Još {profil.iskustvo.doIduce - profil.iskustvo.uRazini} XP do sljedeće razine</small>
        {/if}
      </div>
      <div class="stil-red">
        <StilIgrePojasnjenje stilIgre={profil.stilIgre} id={stilId} />
      </div>
      {#if prikaziDijeljenje && tekstDijeljenja}
        <div class="dijeljenje-profila">
          <GumbPodijeli
            tekst={tekstDijeljenja}
            natpis="Podijeli profil"
            vrsta="profil"
            izvor="profil"
          />
        </div>
      {/if}
    </div>
  </div>
</div>

<style>
  .profil-zaglavlje-red { min-width: 0; }
  .zaglavlje-profila {
    position: relative;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    gap: 16px;
    min-width: 0;
  }
  .stil-red { display: none; }
  .dijeljenje-profila {
    margin-top: 8px;
    min-width: 0;
    max-width: 100%;
  }
  .dijeljenje-profila :global(.gumb-podijeli) {
    max-width: 100%;
    padding: 8px 14px;
    font-size: var(--tekst-sitni);
  }
  .avatar-uredivanje, .avatar-omotac {
    position: relative;
    display: block;
    flex: 0 0 auto;
    margin: 0;
    padding: 0;
    color: inherit;
    text-decoration: none;
  }
  .ikona-uredi {
    position: absolute;
    z-index: 555;
    right: var(--ikona-uredi-razmak, 4px);
    bottom: var(--ikona-uredi-razmak, 4px);
    display: inline-grid;
    place-items: center;
    width: var(--ikona-uredi, 36px);
    height: var(--ikona-uredi, 36px);
    border-radius: 50%;
    border: 1px solid var(--boja-obrub);
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.18);
  }
  .profil-identitet { min-width: 0; display: grid; gap: 4px; }
  .profil-identitet h1 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: clamp(1.8rem, 4vw, 2.8rem);
    line-height: var(--visina-reda-naslov);
    overflow-wrap: anywhere;
  }
  .rang-oznaka {
    color: var(--boja-akcent);
    font-family: var(--font-naslov);
    font-size: 1.35rem;
    font-weight: 800;
    line-height: 1.1;
  }
  .napredak-titule {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
    line-height: 1.35;
  }
  .iskustvo-profila {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
    font-size: var(--tekst-mali);
  }
  .iskustvo-profila strong { color: var(--boja-isticanje-tekst); font-size: 1.25rem; }
  .iskustvo-profila small {
    width: 100%;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }
  .traka-iskustva {
    width: 100%;
    max-width: 100%;
    height: 8px;
    overflow: hidden;
    border-radius: 4px;
    background: var(--boja-obrub);
  }
  .traka-iskustva span {
    display: block;
    height: 100%;
    background: var(--boja-isticanje-slova);
  }

  @media (max-width: 999px) {
    .zaglavlje-profila {
      grid-template-columns: auto minmax(0, 1fr);
      column-gap: 12px;
    }
    .traka-iskustva { width: min(220px, 100%); }
    .dijeljenje-profila :global(.gumb-podijeli) {
      width: 100%;
    }
  }

  @media (min-width: 1000px) {
    .stil-red {
      display: block;
      position: absolute;
      top: 0;
      right: 0;
    }
    .stil-red :global(.stil-omotac) { margin-top: 0; }
    .profil-identitet { padding-right: 240px; }
  }
</style>
