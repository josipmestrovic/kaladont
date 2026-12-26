<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { pushState, replaceState } from '$app/navigation';
  import { page } from '$app/stores';
  import { get } from 'svelte/store';
  import { api } from '$lib/api.js';
  import AktivnostPartije from '$lib/komponente/AktivnostPartije.svelte';
  import KolekcijaRijeci from '$lib/komponente/KolekcijaRijeci.svelte';
  import PostavkeProfila from '$lib/komponente/PostavkeProfila.svelte';
  import ProfileHeader from './ProfileHeader.svelte';
  import ProfileTabs from './ProfileTabs.svelte';
  import ProfileOverview from './ProfileOverview.svelte';
  import ProfileAchievements from './ProfileAchievements.svelte';
  import ZbirkaPregled from './ZbirkaPregled.svelte';
  import IstaknutaDostignuca from './IstaknutaDostignuca.svelte';
  import ProfilGostCta from './ProfilGostCta.svelte';
  import {
    invalidirajProfil,
    osigurajProfil,
    stanjeProfila,
  } from '$lib/stanje-profila.svelte.js';
  import {
    hashZaStanje,
    stanjeIzHasha,
    type DetaljZbirke,
    type JavniProfil,
    type PogledProfila,
    type StanjeProfilaPogleda,
    type VlastitiProfil,
  } from './tipovi.js';
  import {
    brojJavnihPartijaProfila,
    odaberiIstaknutaDostignuca,
    prikaziShareProfila,
    razinaCtaGostaNaProfilu,
  } from '$lib/profil-prazan.js';
  import { tekstDijeljenjaProfila } from '$lib/dijeljenje/indeks.js';
  import { ucitajZastavicuZavrsenogTreninga } from '$lib/trening-onboarding.js';

  let {
    nacin,
    igracId = null,
    prikazujePostavke = false,
  }: {
    nacin: 'vlastiti' | 'javni';
    igracId?: string | null;
    prikazujePostavke?: boolean;
  } = $props();

  let javniProfil = $state<JavniProfil | null>(null);
  let greskaJavnogProfila = $state<string | null>(null);
  const profil = $derived<VlastitiProfil | JavniProfil | null>(
    nacin === 'vlastiti'
      ? stanjeProfila.potpun
        ? stanjeProfila.profil as VlastitiProfil | null
        : null
      : javniProfil,
  );
  const greska = $derived(
    nacin === 'vlastiti'
      ? stanjeProfila.status === 'greska'
        ? 'Neuspjelo dohvaćanje profila.'
        : null
      : greskaJavnogProfila,
  );
  let aktivniPogled = $state<PogledProfila>('pregled');
  let detaljZbirke = $state<DetaljZbirke>('kartice');
  let ucitanaAktivnost = $state(false);
  let fokusNakonKartica = $state<'dostignuca' | 'kolekcija' | null>(null);
  let zahtjevId = 0;

  const vlasnik = $derived(nacin === 'vlastiti');
  const jeGost = $derived(vlasnik && (profil as VlastitiProfil | null)?.vrsta === 'gost');
  let treningZavrsenLokalno = $state(false);
  const razinaGostCta = $derived(
    profil ? razinaCtaGostaNaProfilu({ jeGost, profil }) : 'nema',
  );
  const istaknuta = $derived(profil ? odaberiIstaknutaDostignuca(profil.dostignuca.dostignuca) : []);
  const prikaziShare = $derived(
    profil ? prikaziShareProfila({ nacin, jeGost, profil }) : false,
  );
  const tekstShare = $derived.by(() => {
    if (!profil || !prikaziShare) return '';
    return tekstDijeljenjaProfila({
      nadimak: profil.nadimak,
      razina: profil.iskustvo.razina,
      rang: profil.rang ?? 'Piskaralo',
      odigraneJavne: brojJavnihPartijaProfila(profil),
      javniIgracId: jeGost ? null : profil.igracId,
    });
  });
  const prikaziAktivnost = $derived(
    nacin === 'vlastiti'
      ? (profil as VlastitiProfil | null)?.vrsta === 'admin'
      : Boolean((profil as JavniProfil | null)?.mozeVidjetiAktivnost),
  );

  function zapisiHash(
    stanje: StanjeProfilaPogleda,
    povijest: 'push' | 'replace',
    izKartica = false,
  ) {
    if (typeof window === 'undefined') return;
    const hash = hashZaStanje(stanje);
    if (window.location.hash === hash) return;
    const url = `${window.location.pathname}${window.location.search}${hash}`;
    const trenutno = get(page).state;
    if (povijest === 'push') pushState(url, { ...trenutno, zbirkaIzKartica: izKartica });
    else replaceState(url, trenutno);
  }

  function postaviStanje(
    stanje: StanjeProfilaPogleda,
    povijest: 'push' | 'replace' | 'ne',
    izKartica = false,
  ) {
    if (stanje.pogled === 'povijest' && !prikaziAktivnost) return;
    aktivniPogled = stanje.pogled;
    detaljZbirke = stanje.pogled === 'zbirka' ? stanje.detaljZbirke : 'kartice';
    if (stanje.pogled === 'povijest') ucitanaAktivnost = true;
    if (povijest !== 'ne') zapisiHash(
      { pogled: stanje.pogled, detaljZbirke: stanje.pogled === 'zbirka' ? stanje.detaljZbirke : 'kartice' },
      povijest,
      izKartica,
    );
  }

  async function fokusirajVidiSve() {
    const koji = fokusNakonKartica;
    fokusNakonKartica = null;
    if (!koji) return;
    await tick();
    const id = koji === 'kolekcija' ? 'zbirka-vidi-kolekcija' : 'zbirka-vidi-dostignuca';
    document.getElementById(id)?.focus({ preventScroll: true });
  }

  async function fokusirajNaslovDetalja() {
    await tick();
    document.getElementById('naslov-zbirka-detalj')?.focus({ preventScroll: true });
  }

  function otvoriDetalj(detalj: 'dostignuca' | 'kolekcija') {
    postaviStanje({ pogled: 'zbirka', detaljZbirke: detalj }, 'push', true);
    void fokusirajNaslovDetalja();
  }

  function natragNaKartice() {
    fokusNakonKartica = detaljZbirke === 'kolekcija' ? 'kolekcija' : 'dostignuca';
    if (get(page).state.zbirkaIzKartica) {
      history.back();
      return;
    }
    postaviStanje({ pogled: 'zbirka', detaljZbirke: 'kartice' }, 'replace');
    void fokusirajVidiSve();
  }

  async function skrolajNaDetaljZbirke() {
    await tick();
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
    const cilj =
      document.getElementById('zbirka-dostignuca')
      ?? document.getElementById('naslov-zbirka-detalj')
      ?? document.getElementById('panel-profil-zbirka');
    cilj?.scrollIntoView({ block: 'start' });
  }

  async function otvoriIstaknutaDostignuca() {
    const izKartica = aktivniPogled === 'zbirka' && detaljZbirke === 'kartice';
    postaviStanje({ pogled: 'zbirka', detaljZbirke: 'dostignuca' }, 'push', izKartica);
    await skrolajNaDetaljZbirke();
    document.getElementById('naslov-zbirka-detalj')?.focus({ preventScroll: true });
  }

  function odaberiTab(pogled: PogledProfila) {
    if (pogled === 'zbirka' && aktivniPogled === 'zbirka' && detaljZbirke !== 'kartice') {
      natragNaKartice();
      return;
    }
    if (pogled === aktivniPogled) return;
    postaviStanje({ pogled, detaljZbirke: 'kartice' }, 'replace');
  }

  function primijeniHashPogled() {
    if (!profil) return;
    const izHasha = stanjeIzHasha(window.location.hash);
    if (!izHasha || (izHasha.pogled === 'povijest' && !prikaziAktivnost)) {
      postaviStanje({ pogled: 'pregled', detaljZbirke: 'kartice' }, 'replace');
      return;
    }
    // Stari hash ostaje u adresi. Ne skrolamo: tab i detalj ostaju gdje jesu.
    postaviStanje(izHasha, 'ne');
    if (izHasha.pogled === 'zbirka' && izHasha.detaljZbirke === 'kartice') void fokusirajVidiSve();
  }

  async function ucitaj() {
    if (nacin === 'vlastiti') {
      invalidirajProfil();
      await osigurajProfil();
      return;
    }
    const id = ++zahtjevId;
    greskaJavnogProfila = null;
    javniProfil = null;
    try {
      const odgovor = await api<JavniProfil>(`/profil/javni/${igracId}`);
      if (id !== zahtjevId) return;
      javniProfil = odgovor;
    } catch (e) {
      if (id !== zahtjevId) return;
      greskaJavnogProfila = e instanceof Error ? e.message : 'Neuspjelo dohvaćanje profila.';
    }
  }

  onMount(() => {
    treningZavrsenLokalno = ucitajZastavicuZavrsenogTreninga(
      typeof localStorage === 'undefined' ? null : localStorage,
    );
    const naPromjenuHasha = () => { void primijeniHashPogled(); };
    window.addEventListener('hashchange', naPromjenuHasha);
    window.addEventListener('popstate', naPromjenuHasha);
    return () => {
      window.removeEventListener('hashchange', naPromjenuHasha);
      window.removeEventListener('popstate', naPromjenuHasha);
      zahtjevId += 1;
    };
  });

  $effect(() => {
    void nacin;
    void igracId;
    void ucitaj();
  });

  $effect(() => {
    if (!profil) return;
    queueMicrotask(() => void primijeniHashPogled());
  });
</script>

<main class="profil-stranica">
  {#if greska}
    <p role="alert" class="greska">{greska}</p>
  {:else if profil}
    <ProfileHeader
      {profil}
      {vlasnik}
      stilId={vlasnik ? 'stil-igre-vlastiti' : 'stil-igre-javni'}
      tekstDijeljenja={tekstShare}
      prikaziDijeljenje={prikaziShare}
    />

    {#if prikazujePostavke && vlasnik}
      <PostavkeProfila />
    {:else}
      {#if razinaGostCta !== 'nema'}
        <ProfilGostCta razina={razinaGostCta} />
      {/if}

      <IstaknutaDostignuca dostignuca={istaknuta} onOtvori={() => void otvoriIstaknutaDostignuca()} />

      <ProfileTabs
        {aktivniPogled}
        {prikaziAktivnost}
        onPromjena={odaberiTab}
      />

      <div
        role="tabpanel"
        id="panel-profil-pregled"
        aria-labelledby="tab-profil-pregled"
        hidden={aktivniPogled !== 'pregled'}
      >
        {#if aktivniPogled === 'pregled'}
          <ProfileOverview {profil} {vlasnik} {jeGost} {treningZavrsenLokalno} />
        {/if}
      </div>

      <div
        role="tabpanel"
        id="panel-profil-zbirka"
        aria-labelledby="tab-profil-zbirka"
        hidden={aktivniPogled !== 'zbirka'}
      >
        {#if aktivniPogled === 'zbirka' && detaljZbirke === 'kartice'}
          <ZbirkaPregled {profil} javni={nacin === 'javni'} onDetalj={otvoriDetalj} />
        {:else if aktivniPogled === 'zbirka'}
          <div
            class="zbirka-detalj"
            id={detaljZbirke === 'dostignuca' ? 'zbirka-dostignuca' : 'zbirka-kolekcija'}
          >
            <button type="button" class="natrag" onclick={natragNaKartice}>← Zbirka</button>
            <h2 id="naslov-zbirka-detalj" tabindex="-1">
              {detaljZbirke === 'dostignuca' ? 'Dostignuća' : 'Kolekcija riječi'}
            </h2>
            {#if detaljZbirke === 'dostignuca'}
              <ProfileAchievements
                {profil}
                {vlasnik}
                {jeGost}
                javniIgracIdZaShare={jeGost ? null : profil.igracId}
                bezNaslova
              />
            {:else}
              <KolekcijaRijeci
                igracId={profil.igracId}
                igracNaziv={profil.nadimak}
                javni={nacin === 'javni'}
              />
            {/if}
          </div>
        {/if}
      </div>

      {#if prikaziAktivnost}
        <div
          role="tabpanel"
          id="panel-profil-povijest"
          aria-labelledby="tab-profil-povijest"
          hidden={aktivniPogled !== 'povijest'}
        >
          {#if ucitanaAktivnost}
            <AktivnostPartije igracId={profil.igracId} />
          {/if}
        </div>
      {/if}
    {/if}
  {:else}
    <section class="profil-ucitavanje" role="status" aria-label="Učitavanje profila" aria-busy="true">
      <div class="profil-ucitavanje-zaglavlje">
        <div class="profil-kostur profil-kostur-avatar"></div>
        <div class="profil-kostur-identitet">
          <div class="profil-kostur profil-kostur-ime"></div>
          <div class="profil-kostur profil-kostur-rang"></div>
          <div class="profil-kostur profil-kostur-xp"></div>
        </div>
      </div>
      <div class="profil-ucitavanje-tabovi">
        <div class="profil-kostur"></div>
        <div class="profil-kostur"></div>
        <div class="profil-kostur"></div>
      </div>
    </section>
  {/if}
</main>

<style>
  .profil-stranica {
    padding: 24px 0;
    display: flex;
    flex-direction: column;
    gap: 24px;
  }
  .greska { color: var(--boja-akcent); }
  .zbirka-detalj { display: grid; gap: 12px; }
  .natrag {
    justify-self: start;
    padding: 8px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
  .natrag:focus-visible,
  #naslov-zbirka-detalj:focus {
    outline: 2px solid var(--boja-fokus);
    outline-offset: 2px;
  }
  #naslov-zbirka-detalj {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 1.4rem;
  }
  .profil-ucitavanje { display: grid; gap: 24px; min-height: 420px; }
  .profil-ucitavanje-zaglavlje {
    display: grid;
    grid-template-columns: 120px minmax(0, 1fr);
    gap: 16px;
  }
  .profil-kostur {
    border-radius: 8px;
    background: linear-gradient(90deg, var(--boja-obrub), var(--boja-povrsina-2), var(--boja-obrub));
    background-size: 200% 100%;
    animation: sjaj 1.2s linear infinite;
  }
  .profil-kostur-avatar { width: 120px; height: 120px; border-radius: 50%; }
  .profil-kostur-identitet { display: grid; gap: 10px; align-content: start; }
  .profil-kostur-ime { height: 36px; width: min(280px, 70%); }
  .profil-kostur-rang { height: 22px; width: 120px; }
  .profil-kostur-xp { height: 16px; width: 200px; }
  .profil-ucitavanje-tabovi {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }
  .profil-ucitavanje-tabovi .profil-kostur { height: 40px; }

  @keyframes sjaj {
    0% { background-position: 100% 0; }
    100% { background-position: -100% 0; }
  }
</style>
