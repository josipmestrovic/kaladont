<script lang="ts">
  import { onMount } from 'svelte';
  import type { MetrikeMisijaIgre } from 'zajednicko';
  import GumbPodijeli from '$lib/komponente/GumbPodijeli.svelte';
  import { tekstPozivnicePrivatneSobe } from '$lib/dijeljenje/pozivnica-sobe.js';
  import { dohvatiKatalogIzazova } from '$lib/izazovi-klijent.js';
  import { jeRegistriranKorisnik } from '$lib/identitet.js';
  import { dohvatiStanjeMisija } from '$lib/misije-klijent.js';
  import {
    primijeniGostPohranuNaStanje,
    primijeniMetrikeNaGostPohranu,
    procitajGostMisijePohranu,
    spremiGostMisijePohranu,
    uskladiGostPohranuSaStanjem,
  } from '$lib/misije-gost-pohrana.js';
  import {
    brojIgaraZaOnboarding,
    dnevnaMisijaJeDovrsena,
    prikaziOnboardingSljedeceKorake,
    sastaviKorakeOnboardinga,
  } from '$lib/onboarding-sljedeci-koraci.js';
  import {
    procitajBrojStvarnihIgara,
    zabiljeziZavrsenuStvarnuIgru,
  } from '$lib/odigrane-stvarne-igre.js';
  import { osigurajProfil, stanjeProfila } from '$lib/stanje-profila.svelte.js';
  import { zabiljeziUmamiDogadjaj, type UmamiIzvor } from '$lib/umami.js';

  let {
    kontekst,
    kodSobe = null,
    izvor,
    igracId = null,
    partijaId = null,
    odigraneJavne = undefined,
    metrikeMisijaGosta = null,
    onOdlazak,
  }: {
    kontekst: string;
    kodSobe?: string | null;
    izvor: Extract<UmamiIzvor, 'zavrsetak_partije' | 'zavrsetak_treninga' | 'zavrsetak_izazova'>;
    igracId?: string | null;
    partijaId?: string | null;
    odigraneJavne?: number;
    metrikeMisijaGosta?: MetrikeMisijaIgre | null;
    onOdlazak?: (putanja: string, event: MouseEvent) => void;
  } = $props();

  let izazovDanaDovrsen = $state(false);
  let dnevnaMisijaDovrsena = $state(false);
  let dnevniStatusSpreman = $state(false);
  let origin = $state('');
  let lokalniBroj = $state(0);

  const jeGost = $derived(!jeRegistriranKorisnik());
  const brojIgara = $derived(
    brojIgaraZaOnboarding({
      lokalniBroj,
      odigraneJavne: odigraneJavne ?? stanjeProfila.profil?.odigraneJavne,
    }),
  );
  const prikazi = $derived(prikaziOnboardingSljedeceKorake({ kontekst, brojIgara }));
  const koraci = $derived(
    sastaviKorakeOnboardinga({
      kontekst,
      kodSobe,
      izazovDanaDovrsen,
      dnevnaMisijaDovrsena,
      jeGost,
    }),
  );
  const tekstPozivnice = $derived(
    koraci.poziv.kodSobe && origin
      ? tekstPozivnicePrivatneSobe(origin, koraci.poziv.kodSobe)
      : '',
  );

  async function ucitajDnevniStatus() {
    try {
      const katalog = await dohvatiKatalogIzazova();
      izazovDanaDovrsen = Boolean(katalog.dnevni?.dovrsenDanas);
    } catch {
      izazovDanaDovrsen = false;
    }
    try {
      await osigurajProfil();
      const id = igracId ?? stanjeProfila.profil?.igracId ?? null;
      let stanje = await dohvatiStanjeMisija();
      if (jeGost && id) {
        let pohrana = uskladiGostPohranuSaStanjem(id, stanje, procitajGostMisijePohranu());
        if (metrikeMisijaGosta) {
          pohrana = primijeniMetrikeNaGostPohranu(pohrana, stanje, metrikeMisijaGosta);
        }
        spremiGostMisijePohranu(pohrana);
        stanje = primijeniGostPohranuNaStanje(stanje, pohrana);
      }
      dnevnaMisijaDovrsena = dnevnaMisijaJeDovrsena({
        aktivneDnevne: stanje.dnevne.aktivne.length,
        danasDovrseneDnevne: stanje.dnevne.danasDovrsene.length,
      });
    } catch {
      dnevnaMisijaDovrsena = false;
    } finally {
      dnevniStatusSpreman = true;
    }
  }

  onMount(() => {
    origin = window.location.origin;
    const id = igracId ?? stanjeProfila.profil?.igracId;
    lokalniBroj = zabiljeziZavrsenuStvarnuIgru({
      igracId: id,
      partijaId,
      kontekst,
    });
    if (!partijaId) lokalniBroj = procitajBrojStvarnihIgara(id);
    void ucitajDnevniStatus();
  });

  function naDnevniKlik(event: MouseEvent) {
    if (koraci.dnevni.vrsta === 'dnevna_misija' || koraci.dnevni.vrsta === 'sutra') {
      zabiljeziUmamiDogadjaj('navigacija-klik', { odrediste: 'misije', izvor });
    } else {
      zabiljeziUmamiDogadjaj('mod-klik', { mod: 'izazovi', izvor });
    }
    onOdlazak?.(koraci.dnevni.href, event);
  }

  function naPozivKlik(event: MouseEvent) {
    zabiljeziUmamiDogadjaj('mod-klik', { mod: 'privatna_soba', izvor });
    if (koraci.poziv.href) onOdlazak?.(koraci.poziv.href, event);
  }
</script>

{#if prikazi}
  <section class="onboarding-sto-dalje" aria-labelledby="onboarding-sto-dalje-naslov" data-testid="onboarding-sto-dalje">
    <h2 id="onboarding-sto-dalje-naslov">Što dalje</h2>
    <div class="koraci">
      {#if dnevniStatusSpreman}
        <a
          href={koraci.dnevni.href}
          class="korak"
          data-testid="onboarding-dnevni-hook"
          onclick={naDnevniKlik}
        >
          <strong>{koraci.dnevni.natpis}</strong>
          <span>{koraci.dnevni.opis}</span>
        </a>
      {:else}
        <p class="ucitavanje" data-testid="onboarding-dnevni-ucitavanje">Učitavanje dnevnog koraka…</p>
      {/if}
      {#if koraci.poziv.vrsta === 'podijeli_sobu'}
        <div class="korak korak-poziv" data-testid="onboarding-poziv-prijatelja">
          <strong>{koraci.poziv.natpis}</strong>
          <span>{koraci.poziv.opis}</span>
          <GumbPodijeli
            tekst={tekstPozivnice}
            natpis="Podijeli pozivnicu"
            vrsta="privatna_soba"
            {izvor}
            kompaktan
            testId="onboarding-podijeli-pozivnicu"
          />
        </div>
      {:else}
        <a
          href={koraci.poziv.href}
          class="korak"
          data-testid="onboarding-poziv-prijatelja"
          onclick={naPozivKlik}
        >
          <strong>{koraci.poziv.natpis}</strong>
          <span>{koraci.poziv.opis}</span>
        </a>
      {/if}
    </div>
  </section>
{/if}

<style>
  .onboarding-sto-dalje {
    display: grid;
    gap: 10px;
    margin: 16px 0 0;
    padding: 14px 16px;
    border: 1px solid var(--boja-obrub);
    border-radius: 12px;
    background: var(--boja-povrsina-2);
  }

  h2 {
    margin: 0;
    font-size: 1.05rem;
  }

  .koraci {
    display: grid;
    gap: 8px;
  }

  .korak {
    display: grid;
    gap: 4px;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    text-decoration: none;
  }

  .korak strong {
    font-weight: 800;
  }

  .korak span {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  .korak:focus-visible {
    outline: 2px solid var(--boja-fokus);
    outline-offset: 2px;
  }

  .korak-poziv {
    justify-items: start;
  }

  .ucitavanje {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  @media (max-width: 719px) {
    .korak,
    .korak-poziv :global(.gumb-podijeli) {
      width: 100%;
    }
  }
</style>
