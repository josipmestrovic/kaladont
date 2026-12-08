<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { beforeNavigate } from '$app/navigation';
  import { page } from '$app/stores';
  import { api } from '$lib/api.js';
  import {
    grupirajRangiraneLjestvice,
    imaPrikazStanjaLjestvica,
    type PrikazStanjaLjestvica,
  } from '$lib/naslovnica-ljestvice.js';
  import { relativnoVrijemeObavijesti } from '$lib/naslovnica-obavijesti.js';
  import {
    granicaProcitanoNakonPregledaSanducica,
    smijeOznacitiPregledSanducicaPriIzlasku,
  } from '$lib/sanducic-pregled.js';
  import {
    obrisiSavSanducic,
    oznaciSavSanducicProcitanim,
    osvjeziSazetakSanducica,
  } from '$lib/stanje-sanducica.svelte.js';
  import {
    MAKS_SANDUCIC_PORUKA_PO_IGRACU,
    TIP_SANDUCIC_NOVA_KOLEKCIONARSKA_RAZINA,
    TIP_SANDUCIC_NOVA_XP_RAZINA,
    TIP_SANDUCIC_NOVA_ZVJEZDICA,
    TIP_SANDUCIC_PRIJAVA_IGRACA_NIJE_UVAZENA,
    TIP_SANDUCIC_PRIJAVA_IGRACA_UVAZENA,
    TIP_SANDUCIC_PRIJAVA_RIJEC_DODANA,
    TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_DODANA,
    TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_UKLONJENA,
    TIP_SANDUCIC_PRIJAVA_RIJEC_UKLONJENA,
    dohvatiDefinicijuDostignuca,
    normalizirajNapomenuPrijave,
    type OdgovorSazetkaLjestvice,
    type SanducicPorukaDetalj,
  } from 'zajednicko';

  let poruke = $state<SanducicPorukaDetalj[]>([]);
  let ucitavanje = $state(true);
  let greska = $state<string | null>(null);
  let greskaAkcije = $state<string | null>(null);
  let brisanje = $state(false);
  let istaknutiId = $state<string | null>(null);
  let ciljanaPoruka = $state<SanducicPorukaDetalj | null>(null);
  let ciljanaNedostupna = $state(false);
  let zahtjevGen = 0;
  /** #183: doAt pri izlasku — samo poruke postojeće u trenutku ulaska. */
  let granicaUlaska: Date | null = null;
  let ucitavanjeUspjelo = false;
  let pregledVecOznacen = false;
  let stanjeLjestvica = $state<PrikazStanjaLjestvica>({ vremenske: [], napredak: null });

  const prikazanePoruke = $derived.by(() => {
    if (!ciljanaPoruka) return poruke;
    if (poruke.some((p) => p.id === ciljanaPoruka!.id)) return poruke;
    return [ciljanaPoruka, ...poruke];
  });

  function formatirajVrijeme(iso: string): string {
    try {
      return new Date(iso).toLocaleString('hr-HR', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  }

  function tekstPolje(podaci: Record<string, unknown>, kljuc: string): string {
    const vrijednost = podaci[kljuc];
    return typeof vrijednost === 'string' ? vrijednost : '';
  }

  function brojPolje(podaci: Record<string, unknown>, kljuc: string): number | null {
    const vrijednost = podaci[kljuc];
    const broj = typeof vrijednost === 'number' ? vrijednost : Number(vrijednost);
    return Number.isFinite(broj) ? broj : null;
  }

  function oblikZvjezdice(broj: number): string {
    if (broj === 1) return 'zvjezdicu';
    if (broj >= 2 && broj <= 4) return 'zvjezdice';
    return 'zvjezdica';
  }

  function jePrijavaTip(tip: string): boolean {
    return (
      tip === TIP_SANDUCIC_PRIJAVA_RIJEC_DODANA
      || tip === TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_DODANA
      || tip === TIP_SANDUCIC_PRIJAVA_RIJEC_UKLONJENA
      || tip === TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_UKLONJENA
      || tip === TIP_SANDUCIC_PRIJAVA_IGRACA_UVAZENA
      || tip === TIP_SANDUCIC_PRIJAVA_IGRACA_NIJE_UVAZENA
    );
  }

  async function ucitaj(): Promise<boolean> {
    const gen = ++zahtjevGen;
    ucitavanje = true;
    greska = null;
    try {
      const params = new URLSearchParams();
      params.set('limit', String(MAKS_SANDUCIC_PORUKA_PO_IGRACU));
      const odgovor = await api<{ ok: true; poruke: SanducicPorukaDetalj[]; sljedeciCursor: string | null }>(
        `/sanducic?${params.toString()}`,
      );
      if (gen !== zahtjevGen) return false;
      poruke = odgovor.poruke;
      if (ciljanaPoruka && poruke.some((p) => p.id === ciljanaPoruka!.id)) {
        ciljanaPoruka = null;
      }
      // Granica tek nakon uspješnog učitavanja — inače izlazak ne smije označiti pročitano.
      if (!granicaUlaska) granicaUlaska = new Date();
      ucitavanjeUspjelo = true;
      return true;
    } catch {
      if (gen !== zahtjevGen) return false;
      greska = 'Ne mogu učitati obavijesti.';
      poruke = [];
      ucitavanjeUspjelo = false;
      return false;
    } finally {
      if (gen === zahtjevGen) ucitavanje = false;
    }
  }

  /** #183: trajno označavanje tek pri izlasku; lokalni popis se ne mutira tijekom posjeta. */
  function oznaciPregledanePriIzlasku(opcije?: { osvjeziBadge?: boolean }): void {
    if (!smijeOznacitiPregledSanducicaPriIzlasku({ ucitavanjeUspjelo, granicaUlaska })) {
      return;
    }
    const doAt = new Date(granicaProcitanoNakonPregledaSanducica(granicaUlaska!));
    // Keepalive prvi — preživi hard unload; idempotentan doAt.
    if (!pregledVecOznacen) {
      pregledVecOznacen = true;
      void oznaciSavSanducicProcitanim(doAt, { keepalive: true }).catch(() => {
        /* izlazak ne smije blokirati navigaciju */
      });
    }
    // SPA: await PUT + sazetak (novije od doAt ostaju u badgeu; bez optimističnog brisanja).
    if (opcije?.osvjeziBadge) {
      void oznaciSavSanducicProcitanim(doAt).catch(() => {
        /* badge se može osvježiti kasnije socketom */
      });
    }
  }

  async function obrisiSve(): Promise<void> {
    if (prikazanePoruke.length === 0 || brisanje) return;
    if (!confirm('Želiš li obrisati sve obavijesti?')) return;
    brisanje = true;
    greskaAkcije = null;
    try {
      await obrisiSavSanducic();
      poruke = [];
      ciljanaPoruka = null;
      ciljanaNedostupna = false;
      istaknutiId = null;
      await osvjeziSazetakSanducica();
    } catch {
      greskaAkcije = 'Ne mogu obrisati obavijesti.';
    } finally {
      brisanje = false;
    }
  }

  function istakniPoruku(id: string): void {
    istaknutiId = id;
    queueMicrotask(() => {
      document.getElementById(`obavijest-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  async function obradiDeepLink(id: string): Promise<void> {
    if (poruke.some((p) => p.id === id)) {
      istakniPoruku(id);
      return;
    }
    try {
      const odgovor = await api<{ ok: true; poruka: SanducicPorukaDetalj }>(`/sanducic/${id}`);
      // #183: zadrži stvarni status pročitanosti — ne forsira pročitano pri deep-linku.
      ciljanaPoruka = odgovor.poruka;
      ciljanaNedostupna = false;
      istakniPoruku(id);
    } catch {
      ciljanaPoruka = null;
      ciljanaNedostupna = true;
    }
  }

  async function ucitajIDeepLink(): Promise<void> {
    const ok = await ucitaj();
    if (!ok) return;
    const id = $page.url.searchParams.get('id');
    if (id) await obradiDeepLink(id);
  }

  async function ucitajRangove(): Promise<void> {
    try {
      const odgovor = await api<OdgovorSazetkaLjestvice>('/ljestvice/sazetak');
      stanjeLjestvica = grupirajRangiraneLjestvice(odgovor.rangirani ?? []);
    } catch {
      stanjeLjestvica = { vremenske: [], napredak: null };
    }
  }

  onMount(() => {
    void ucitajIDeepLink();
    void ucitajRangove();
  });

  // Označi samo pri stvarnom izlasku s /obavijesti (ne pri ?id= deep-linku na istoj ruti).
  beforeNavigate(({ to }) => {
    if (to?.url.pathname === '/obavijesti') return;
    oznaciPregledanePriIzlasku({ osvjeziBadge: true });
  });

  onDestroy(() => {
    // Rezerva za hard unload (tab close) ako beforeNavigate nije stigao.
    oznaciPregledanePriIzlasku();
  });
</script>

<svelte:head>
  <title>Obavijesti — Kaladont</title>
</svelte:head>

<main class="obavijesti-okvir">
<div class="obavijesti">
  <header class="zaglavlje">
    <h1>Obavijesti</h1>
    <div class="akcije">
      <button
        type="button"
        class="obrisi-sve"
        disabled={brisanje || prikazanePoruke.length === 0}
        onclick={() => void obrisiSve()}
      >
        Obriši sve obavijesti
      </button>
    </div>
  </header>

  {#if ciljanaNedostupna}
    <p class="stanje upozorenje" role="status">Obavijest više nije dostupna.</p>
  {/if}

  {#if greskaAkcije}
    <p class="stanje upozorenje" role="alert">{greskaAkcije}</p>
  {/if}

  {#if greska}
    <div class="greska" role="alert">
      <p>{greska}</p>
      <button type="button" onclick={() => void ucitajIDeepLink()}>Pokušaj ponovno</button>
    </div>
  {:else if ucitavanje && prikazanePoruke.length === 0}
    <p class="stanje">Učitavanje…</p>
  {:else if prikazanePoruke.length === 0}
    <p class="stanje">Zasad nema obavijesti.</p>
  {:else}
    <ul class="lista">
      {#each prikazanePoruke as poruka (poruka.id)}
        <li id="obavijest-{poruka.id}">
          <article
            class="stavka"
            class:novo={!poruka.procitano}
            class:procitano={poruka.procitano}
            class:istaknuto={istaknutiId === poruka.id}
          >
            <img class="ikona" src="/ikone/81-mailbox.webp" alt="" aria-hidden="true" width="36" height="36" />
            <div class="tekst">
              <div class="naslovni-red">
                {#if !poruka.procitano}
                  <span class="tockica" aria-hidden="true"></span>
                {/if}
                <strong class:naslov-muted={poruka.procitano}>{poruka.naslov}</strong>
                {#if !poruka.procitano}
                  <span class="oznaka-novo">Nepročitano</span>
                {:else}
                  <span class="oznaka-procitano">Pročitano</span>
                {/if}
              </div>
              {#if poruka.tip === TIP_SANDUCIC_NOVA_XP_RAZINA}
                <p class="tijelo">
                  Bravo! Dosegnuo/la si <strong class="istaknuto-lvl">LVL {brojPolje(poruka.podaci, 'razina') ?? '?'}</strong>!
                </p>
              {:else if poruka.tip === TIP_SANDUCIC_NOVA_ZVJEZDICA}
                {@const naziv = tekstPolje(poruka.podaci, 'naziv') || 'dostignuće'}
                {@const broj = brojPolje(poruka.podaci, 'zvjezdice') ?? 1}
                {@const opis = dohvatiDefinicijuDostignuca(tekstPolje(poruka.podaci, 'dostignuceId'))?.opis}
                <p class="tijelo tijelo-dostignuce">
                  {#if broj <= 1}
                    Bravo! Otključano dostignuće <strong>{naziv}</strong>: {broj}.
                  {:else}
                    Bravo! Dostignuće <strong>{naziv}</strong> sada ima <span class="neprekidaj">{broj} {oblikZvjezdice(broj)}!</span>
                  {/if}
                </p>
                {#if opis}
                  <p class="opis-dostignuca">{opis}</p>
                {/if}
              {:else if poruka.tip === TIP_SANDUCIC_NOVA_KOLEKCIONARSKA_RAZINA}
                <p class="tijelo tijelo-dostignuce">
                  Bravo! Otključana kolekcionarska razina <strong>{tekstPolje(poruka.podaci, 'naziv') || 'nova razina'}</strong>!
                </p>
              {:else if jePrijavaTip(poruka.tip)}
                {@const rijec = tekstPolje(poruka.podaci, 'rijec') || 'prijavljena riječ'}
                {@const nadimak = tekstPolje(poruka.podaci, 'nadimak') || 'korisnika'}
                {@const napomena = normalizirajNapomenuPrijave(poruka.podaci.napomena)}
                <p class="tijelo tijelo-prijava">
                  {#if poruka.tip === TIP_SANDUCIC_PRIJAVA_RIJEC_DODANA}
                    Riječ „<strong>{rijec}</strong>” koju si prijavio/la <strong>JE DODANA</strong> u rječnik. Hvala na pomoći! :)
                  {:else if poruka.tip === TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_DODANA}
                    Riječ „<strong>{rijec}</strong>” koju si prijavio/la <strong>NIJE DODANA</strong> u rječnik. Hvala na pokušaju! :)
                  {:else if poruka.tip === TIP_SANDUCIC_PRIJAVA_RIJEC_UKLONJENA}
                    Riječ „<strong>{rijec}</strong>” koju si prijavio/la <strong>JE UKLONJENA</strong> iz rječnika. Hvala na pomoći! :)
                  {:else if poruka.tip === TIP_SANDUCIC_PRIJAVA_RIJEC_NIJE_UKLONJENA}
                    Riječ „<strong>{rijec}</strong>” koju si prijavio/la <strong>NIJE UKLONJENA</strong> iz rječnika. Hvala što si pokušao pomoć i samo tako nastavi!
                  {:else if poruka.tip === TIP_SANDUCIC_PRIJAVA_IGRACA_UVAZENA}
                    {#if poruka.podaci.razlog === 'pogrdan_nadimak'}
                      Tvoja prijava vulgarnog nadimka za korisnika „<strong>{nadimak}</strong>” <strong>JE UVAŽENA</strong>. Hvala ti što pomažeš poboljšati Kaladont! :)
                    {:else}
                      Tvoja prijava igrača „<strong>{nadimak}</strong>” <strong>JE UVAŽENA</strong>. Hvala ti što pomažeš poboljšati Kaladont! :)
                    {/if}
                  {:else}
                    {#if poruka.podaci.razlog === 'pogrdan_nadimak'}
                      Tvoja prijava vulgarnog nadimka za korisnika „<strong>{nadimak}</strong>” <strong>NIJE UVAŽENA</strong>.
                    {:else}
                      Tvoja prijava igrača „<strong>{nadimak}</strong>” <strong>NIJE UVAŽENA</strong>.
                    {/if}
                  {/if}
                </p>
                {#if napomena}
                  <p class="dodatna-napomena">
                    <span class="oznaka">Dodatna napomena</span>
                    <span class="tekst-napomene">{napomena}</span>
                  </p>
                {/if}
              {:else}
                <p class="tijelo">{poruka.tekst}</p>
              {/if}
              <div class="meta-red">
                <time datetime={poruka.stvorenaAt}>
                  {relativnoVrijemeObavijesti(poruka.stvorenaAt)}
                  <span class="meta-apsolutno">({formatirajVrijeme(poruka.stvorenaAt)})</span>
                </time>
              </div>
              {#if poruka.poveznica}
                <a class="poveznica" href={poruka.poveznica}>Otvori</a>
              {/if}
            </div>
          </article>
        </li>
      {/each}
    </ul>
  {/if}
</div>
{#if imaPrikazStanjaLjestvica(stanjeLjestvica)}
  <aside class="stanje-ljestvica" aria-labelledby="naslov-mjesta-ljestvica">
    <h2 id="naslov-mjesta-ljestvica">Tvoja mjesta na ljestvicama</h2>
    {#if stanjeLjestvica.vremenske.length > 0}
      <div class="vremenske-grupe">
        {#each stanjeLjestvica.vremenske as kontejner (kontejner.id)}
          <section class="kontejner-ljestvice" aria-labelledby="ljestvica-{kontejner.id}">
            <h3 id="ljestvica-{kontejner.id}">{kontejner.naslov}</h3>
            <ul>
              {#each kontejner.stavke as stavka (stavka.href)}
                <li>
                  <a class="redak-ljestvice" href={stavka.href} aria-label={stavka.aria}>
                    <span>{stavka.natpis}</span>
                    <span class="ljestvica-rang">{stavka.rang}</span>
                  </a>
                </li>
              {/each}
            </ul>
          </section>
        {/each}
      </div>
    {/if}
    {#if stanjeLjestvica.napredak}
      <section class="kontejner-ljestvice" aria-labelledby="ljestvica-napredak">
        <h3 id="ljestvica-napredak">{stanjeLjestvica.napredak.naslov}</h3>
        <ul>
          {#each stanjeLjestvica.napredak.stavke as stavka (stavka.href)}
            <li>
              <a class="redak-ljestvice" href={stavka.href} aria-label={stavka.aria}>
                <span>{stavka.natpis}</span>
                <span class="ljestvica-rang">{stavka.rang}</span>
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </aside>
{/if}
</main>

<style>
  .obavijesti-okvir {
    width: 100%;
    margin: 16px 0 48px;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 20px;
  }

  .obavijesti {
    flex: 1.35 1 420px;
    width: 100%;
    max-width: none;
    min-width: min(100%, 420px);
    margin: 0;
    display: grid;
    gap: 16px;
  }

  .stanje-ljestvica {
    flex: 1 1 300px;
    min-width: min(100%, 280px);
    display: grid;
    gap: 16px;
    align-content: start;
  }

  .vremenske-grupe {
    display: grid;
    gap: 10px;
  }

  .kontejner-ljestvice {
    display: grid;
    gap: 4px;
    padding: 12px 14px 8px;
    border: 1px solid color-mix(in srgb, var(--boja-tekst-osnovni) 12%, transparent);
    border-radius: 10px;
  }

  .stanje-ljestvica > h2 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 1.8rem;
  }

  .kontejner-ljestvice h3 {
    margin: 0 0 4px;
    font-family: var(--font-naslov);
    font-size: 1.15rem;
    color: var(--boja-tekst-naslov);
  }

  .kontejner-ljestvice ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .redak-ljestvice {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    border-top: 1px solid color-mix(in srgb, var(--boja-tekst-osnovni) 12%, transparent);
    color: inherit;
    text-decoration: none;
  }

  .redak-ljestvice:hover,
  .redak-ljestvice:focus-visible {
    color: var(--boja-akcent);
  }

  .ljestvica-rang {
    color: var(--boja-crvena);
    font-weight: 700;
    white-space: nowrap;
  }

  @media (max-width: 999px) {
    .obavijesti,
    .stanje-ljestvica {
      flex: 1 1 auto;
      width: 100%;
      max-width: none;
      min-width: 0;
    }
  }

  @media (min-width: 1000px) {
    .obavijesti-okvir {
      width: calc(100% + 32px);
      margin-inline: -16px;
    }
  }

  .zaglavlje {
    display: grid;
    gap: 12px;
  }

  h1 {
    margin: 0;
    font-family: var(--font-naslov);
    font-size: 1.8rem;
  }

  .akcije {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: flex-start;
  }

  .obrisi-sve,
  .greska button {
    min-height: 40px;
    padding: 8px 14px;
    border: 1px solid color-mix(in srgb, var(--boja-tekst-osnovni) 20%, transparent);
    border-radius: 8px;
    background: var(--boja-povrsina, transparent);
    color: var(--boja-tekst-osnovni);
    cursor: pointer;
    font-weight: 600;
  }

  .obrisi-sve:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .stanje,
  .greska {
    padding: 24px 8px;
    text-align: center;
  }

  .upozorenje {
    padding: 8px;
    opacity: 0.9;
  }

  .lista {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 8px;
  }

  .stavka {
    width: 100%;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 12px;
    border: 1px solid color-mix(in srgb, var(--boja-tekst-osnovni) 12%, transparent);
    border-radius: 10px;
    background: transparent;
    color: inherit;
    text-align: left;
  }

  .stavka.novo {
    border-color: color-mix(in srgb, var(--boja-akcent) 45%, transparent);
    background: color-mix(in srgb, var(--boja-akcent) 8%, transparent);
  }

  .stavka.procitano {
    opacity: 0.88;
  }

  .stavka.istaknuto {
    outline: 2px solid var(--boja-akcent);
  }

  .tekst {
    display: grid;
    gap: 6px;
    min-width: 0;
    flex: 1;
  }

  .naslovni-red {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .naslovni-red strong {
    font-size: 1.05rem;
  }

  .naslov-muted {
    font-weight: 600;
    color: var(--boja-tekst-sekundarni);
  }

  .tockica {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--boja-zuta-krema, #f0d878);
  }

  .oznaka-novo,
  .oznaka-procitano {
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
  }

  .oznaka-novo {
    color: var(--boja-akcent);
  }

  .oznaka-procitano {
    color: var(--boja-tekst-sekundarni);
    font-weight: 600;
  }

  .tijelo {
    margin: 0;
    line-height: 1.45;
    white-space: pre-wrap;
  }

  .tijelo-dostignuce,
  .tijelo-prijava {
    white-space: normal;
  }

  .tijelo strong,
  .istaknuto-lvl {
    color: var(--boja-isticanje-tekst);
    font-weight: 700;
  }

  .tijelo-dostignuce strong,
  .tijelo-prijava strong {
    color: var(--boja-zlato-tekst);
    font-weight: 800;
  }

  .neprekidaj {
    white-space: nowrap;
  }

  .opis-dostignuca {
    margin: 4px 0 0;
    line-height: 1.4;
    font-size: 0.92rem;
    opacity: 0.85;
  }

  .dodatna-napomena {
    margin: 6px 0 0;
    line-height: 1.45;
    color: var(--boja-zlato-tekst);
    font-weight: 700;
  }

  .dodatna-napomena .oznaka {
    display: block;
    font-size: 0.85rem;
    font-weight: 800;
    margin-bottom: 2px;
  }

  .dodatna-napomena .tekst-napomene {
    white-space: pre-wrap;
  }

  .meta-red {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 12px;
    align-items: center;
  }

  .meta-red time {
    font-size: 0.85rem;
    opacity: 0.75;
  }

  .meta-apsolutno {
    margin-left: 4px;
    opacity: 0.8;
  }

  .poveznica {
    font-weight: 600;
    color: var(--boja-akcent);
    width: fit-content;
  }

  .ikona {
    flex-shrink: 0;
    margin-top: 2px;
  }
</style>
