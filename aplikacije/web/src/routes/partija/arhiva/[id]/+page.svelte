<script lang="ts">
  import { page } from '$app/stores';
  import { api } from '$lib/api.js';
  import Header from '$lib/komponente/Header.svelte';
  import { nadimakJeVecGost, prikazImenaIgraca } from '$lib/prikaz-imena.js';
  import { pokaziUspjeh } from '$lib/uspjeh-obavijest.svelte.js';

  interface Plasman {
    igracId: string;
    nadimak: string;
    plasman: number;
    bodovi: number;
    eliminacije: number;
    nacinIspadanja: string | null;
    javniProfil: boolean;
    jeBot?: boolean;
  }

  interface Arhiva {
    partijaId: string;
    mod: import('zajednicko').ModPartije;
    pravila?: import('zajednicko').PravilnikPartije;
    pocetak: string;
    kraj: string;
    plasmani: Plasman[];
  }

  let arhiva = $state<Arhiva | null>(null);
  let greska = $state<string | null>(null);
  let prijavljeniIgrac = $state<Plasman | null>(null);
  let porukaPrijave = $state<string | null>(null);
  let slanje = $state(false);

  function formatirajDatum(datum: string): string {
    return new Date(datum).toLocaleString('hr-HR', { dateStyle: 'medium', timeStyle: 'short' });
  }

  /**
   * PR14: ljudski razlog ispadanja.
   * HINT Bugbot: motor ne piše dokaz_uspjeh/neuspjeh — žrtve dokaza ostaju ne_znam/istek;
   * uz pravilnik dokazi_nastavak preimenuj u jasniji tekst.
   */
  function tekstIspadanja(nacin: string | null, pravila?: string): string {
    if (!nacin || nacin === 'pobjednik') return '';
    if (pravila === 'dokazi_nastavak') {
      if (nacin === 'ne_znam') return 'Dokaz / Ne znam';
      if (nacin === 'istek') return 'Dokaz / istek vremena';
    }
    const mapa: Record<string, string> = {
      kaladont: 'Kaladont',
      istek: 'Istek vremena',
      mrtva_slova: 'Mrtva slova',
      mrtva_slova_baza: 'Nema nastavka',
      mrtva_slova_iskoristeno: 'Sve iskorišteno',
      prekid: 'Izgubljena veza',
      ne_znam: 'Ne znam',
    };
    return mapa[nacin] ?? nacin;
  }

  function nazivPravilnikaArhive(pravila: string | undefined): string {
    if (pravila === 'klasicni') return 'Klasični Kaladont';
    if (pravila === 'dokazi_nastavak') return 'Dokaži nastavak';
    return 'KA-zna';
  }

  async function posaljiPrijavu() {
    if (!arhiva || !prijavljeniIgrac || slanje) return;
    slanje = true;
    porukaPrijave = null;
    try {
      await api<{ poruka: string }>('/prijave-igraca', {
        method: 'POST',
        body: JSON.stringify({
          partijaId: arhiva.partijaId,
          prijavljeniIgracId: prijavljeniIgrac.igracId,
          razlog: 'pogrdan_nadimak',
        }),
      });
      prijavljeniIgrac = null;
      pokaziUspjeh('Igrač je prijavljen.');
    } catch (e) {
      porukaPrijave = e instanceof Error ? e.message : 'Prijava nije uspjela.';
    } finally {
      slanje = false;
    }
  }

  $effect(() => {
    void (async () => {
      try {
        arhiva = (await api<{ partija: Arhiva }>(`/partije/${$page.params.id}/plasmani`)).partija;
      } catch (e) {
        greska = e instanceof Error ? e.message : 'Arhiva igre nije dostupna.';
      }
    })();
  });
</script>

<svelte:head><title>Odigrana stara igra | Kaladont</title></svelte:head>

<Header />

<main class="arhiva-stranica">
  {#if greska}
    <p class="greska" role="alert">{greska}</p>
  {:else if arhiva}
    <header>
      <p class="oznaka-stanja">Odigrana stara igra</p>
      <h1>Završni poredak</h1>
      <p>
        {arhiva.mod === 'dva_igraca' ? 'Dvoboj' : arhiva.mod === 'tri_igraca' ? 'Brza igra' : 'Četveroboj'}
        · {nazivPravilnikaArhive(arhiva.pravila)}
        · {formatirajDatum(arhiva.kraj)}
      </p>
    </header>

    <section class="plasmani" aria-label="Završni poredak">
      {#each arhiva.plasmani as igrac (igrac.igracId)}
        <article class="plasman-red">
          <strong class="plasman-broj">{igrac.plasman}.</strong>
          <div class="igrac-podaci">
            {#if igrac.jeBot}
              <span>{prikazImenaIgraca(true, igrac.nadimak)}</span>
            {:else if igrac.javniProfil}
              <a href={`/profil/javni/${igrac.igracId}`}>{igrac.nadimak}</a>
            {:else}
              <span>{igrac.nadimak}</span>
            {/if}
            {#if igrac.jeBot}
              <small>Bot</small>
            {:else if !igrac.javniProfil && !nadimakJeVecGost(igrac.nadimak)}
              <small>Gost</small>
            {/if}
            <small>{igrac.bodovi} bodova · {igrac.eliminacije} eliminacija</small>
            {#if tekstIspadanja(igrac.nacinIspadanja, arhiva.pravila)}
              <small class="razlog-ispadanja">Ispadanje: {tekstIspadanja(igrac.nacinIspadanja, arhiva.pravila)}</small>
            {/if}
          </div>
          {#if !igrac.jeBot}
            <button type="button" class="prijavi-gumb" title="Prijavi igrača" aria-label={`Prijavi igrača ${igrac.nadimak}`} onclick={() => { prijavljeniIgrac = igrac; porukaPrijave = null; }}>
              ⚑
            </button>
          {/if}
        </article>
      {/each}
    </section>

    {#if porukaPrijave}<p class="poruka" role="status">{porukaPrijave}</p>{/if}
  {:else}
    <p>Učitavanje arhive...</p>
  {/if}
</main>

{#if prijavljeniIgrac}
  <div class="modal-pozadina" role="presentation" onclick={() => (prijavljeniIgrac = null)}>
    <dialog open class="modal" aria-labelledby="prijava-naslov" onclick={(event) => event.stopPropagation()} onkeydown={(event) => event.key === 'Escape' && (prijavljeniIgrac = null)}>
      <h2 id="prijava-naslov">Prijavi igrača</h2>
      <p>Prijavljuješ: <strong>{prijavljeniIgrac.nadimak}</strong> zbog pogrdnog nadimka.</p>
      <div class="modal-akcije">
        <button type="button" onclick={() => (prijavljeniIgrac = null)}>Odustani</button>
        <button type="button" onclick={() => void posaljiPrijavu()} disabled={slanje}>{slanje ? 'Šaljem...' : 'Prijavi'}</button>
      </div>
    </dialog>
  </div>
{/if}

<style>
  .arhiva-stranica { max-width: 760px; margin: 0 auto; padding: 32px 20px 80px; }
  .oznaka-stanja { color: var(--boja-tekst-sekundarni); font-size: .9rem; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; }
  .arhiva-stranica h1 { margin: 8px 0; }
  .plasmani { display: grid; gap: 8px; margin-top: 28px; }
  .plasman-red { display: grid; grid-template-columns: 44px 1fr auto; align-items: center; gap: 14px; padding: 14px 16px; border: 1px solid var(--boja-obrub); border-radius: 8px; background: var(--boja-povrsina); }
  .plasman-broj { font-size: 1.25rem; color: var(--boja-isticanje-tekst); }
  .igrac-podaci { display: grid; gap: 3px; }
  .igrac-podaci a { color: var(--boja-tekst-naslov); font-weight: 700; }
  .igrac-podaci small { color: var(--boja-tekst-sekundarni); }
  .prijavi-gumb { border: 0; background: transparent; color: var(--boja-akcent-tekst); font-size: 1.2rem; cursor: pointer; }
  .greska { color: var(--boja-poraz-tekst); }
  .poruka { margin-top: 16px; padding: 12px; border-radius: 6px; background: var(--boja-uspjeh-pozadina); color: var(--boja-uspjeh-tekst); }
  .modal-pozadina { position: fixed; inset: 0; display: grid; place-items: center; padding: 20px; background: var(--boja-zastor); }
  .modal { width: min(100%, 480px); display: grid; gap: 14px; padding: 24px; border-radius: 8px; background: var(--boja-povrsina); }
  .modal label { display: grid; gap: 6px; font-weight: 700; }
  .modal select, .modal textarea { width: 100%; box-sizing: border-box; padding: 9px; border: 1px solid var(--boja-obrub-jaci); border-radius: 6px; background: var(--boja-povrsina-3); color: var(--boja-tekst-osnovni); font: inherit; }
  .modal-akcije { display: flex; justify-content: end; gap: 8px; }
  .modal-akcije button { padding: 9px 13px; border: 1px solid var(--boja-obrub-jaci); border-radius: 6px; background: transparent; color: var(--boja-tekst-osnovni); cursor: pointer; }
  .modal-akcije button:last-child { border-color: var(--boja-cta-pozadina); background: var(--boja-cta-pozadina); color: var(--boja-cta-tekst); }
</style>
