<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { dohvatiSocket } from '$lib/socket.js';
  import Avatar from '$lib/komponente/Avatar.svelte';
  import { pokreniJednokratniUlaz } from '$lib/animacije/jednokratni-ulaz.js';
  import { obradiClanDiff } from '$lib/animacije/lobby-clan-diff.js';
  import { aktivirajAudio, zagrijGameplayZvukove } from '$lib/audio-manager.js';
  import { idiNaPartiju, preloadKodaRutePartije } from '$lib/navigacija-partija.js';
  import { ZADANI_PRAVILNIK, type PocetakPartije, type StanjePrivatneSobe, type VrstaRijeci } from 'zajednicko';
  import { nazivPravilnika } from '$lib/igraj-rute.js';
  import { zabiljeziUmamiDogadjaj } from '$lib/umami.js';

  const kodSobe = $derived($page.params.kod?.toUpperCase() ?? '');

  const OZNACI_VRSTA: Record<VrstaRijeci, string> = {
    imenica: 'Imenice',
    glagol: 'Glagoli',
    pridjev: 'Pridjevi',
    prilog: 'Prilozi',
    zamjenica: 'Zamjenice',
    broj: 'Brojevi',
    prijedlog: 'Prijedlozi',
    veznik: 'Veznici',
    cestica: 'Čestice',
    uzvik: 'Usklici',
    vlastito_ime: 'Vlastita imena',
  };

  let stanjeSobe = $state<StanjePrivatneSobe | null>(null);
  let greska = $state<string | null>(null);
  /** Soft greška u lobbyju (npr. pokreni / kick) — ne zamjenjuje čekaonicu. */
  let obavijest = $state<string | null>(null);
  let kopirano = $state(false);
  let jeUPartiji = $state(false);
  /** Interni lock nakon Započni — bez novog UI teksta do goto. */
  let pokretanjeUTijeku = $state(false);
  /** Partija već na serveru — retry goto umjesto novog soba:pokreni. */
  let dodijeljenaPartijaId = $state<string | null>(null);
  let greskaPrijelaza = $state<string | null>(null);
  /** Izađi u tijeku — ne briši recovery lock dok goto ne uspije. */
  let izlazakUTijeku = $state(false);
  let zaglavljeEl: HTMLElement | undefined = $state();
  let clanoviSekcijaEl: HTMLElement | undefined = $state();
  let pravilaSekcijaEl: HTMLElement | undefined = $state();
  let clanoviListaEl: HTMLElement | undefined = $state();
  let ocistiUlaze: Array<() => void> = [];
  let lobbyUlazPotrosen = false;
  /** Generacija vizuala — poništava stale tick nakon cancel/start/unmount. */
  let lobbyVizualniCiklus = 0;
  /** Vizualni baseline članova — odvojen od stanjeSobe. */
  let clanBaseline: Set<string> | null = null;

  const jeVlasnik = $derived(
    Boolean(stanjeSobe && stanjeSobe.vlasnikId === stanjeSobe.mojIgracId)
  );
  const imaOdspojenogClana = $derived(
    Boolean(stanjeSobe?.clanovi.some((clan) => clan.privremenoOdspojen))
  );
  const mozePokrenuti = $derived(
    Boolean(stanjeSobe && stanjeSobe.clanovi.length >= 2 && !imaOdspojenogClana)
  );

  function ocistiSveUlaze() {
    lobbyVizualniCiklus += 1;
    const kopija = ocistiUlaze;
    ocistiUlaze = [];
    for (const ocisti of kopija) ocisti();
  }

  function zabiljeziUlaz(ocisti: () => void) {
    const omot = () => {
      ocisti();
      if (ocistiUlaze.length === 0) return;
      ocistiUlaze = ocistiUlaze.filter((fn) => fn !== omot);
    };
    ocistiUlaze.push(omot);
  }

  function resetirajVizualniLobby() {
    clanBaseline = null;
    lobbyUlazPotrosen = false;
    ocistiSveUlaze();
  }

  async function pokreniUlazLobbyja() {
    if (lobbyUlazPotrosen) return;
    lobbyUlazPotrosen = true;
    const ciklus = lobbyVizualniCiklus;
    await tick();
    if (ciklus !== lobbyVizualniCiklus) return;
    if (zaglavljeEl) {
      zabiljeziUlaz(
        pokreniJednokratniUlaz(zaglavljeEl, {
          klasa: 'animacija-fade',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    }
    if (clanoviSekcijaEl) {
      clanoviSekcijaEl.style.setProperty('--anim-indeks', '1');
      zabiljeziUlaz(
        pokreniJednokratniUlaz(clanoviSekcijaEl, {
          klasa: 'animacija-fade-stagger',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    }
    if (pravilaSekcijaEl) {
      pravilaSekcijaEl.style.setProperty('--anim-indeks', '2');
      zabiljeziUlaz(
        pokreniJednokratniUlaz(pravilaSekcijaEl, {
          klasa: 'animacija-fade-stagger',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    }
  }

  async function animirajNoveClanove(noviIds: string[]) {
    if (noviIds.length === 0) return;
    const ciklus = lobbyVizualniCiklus;
    await tick();
    if (ciklus !== lobbyVizualniCiklus) return;
    const limit = Math.min(noviIds.length, 4);
    for (let i = 0; i < limit; i += 1) {
      const id = noviIds[i]!;
      const el = clanoviListaEl?.querySelector<HTMLElement>(`[data-igrac-id="${CSS.escape(id)}"]`);
      if (!el) continue;
      el.style.setProperty('--anim-indeks', String(i));
      zabiljeziUlaz(
        pokreniJednokratniUlaz(el, {
          klasa: 'animacija-fade-stagger',
          imeAnimacije: 'animacija-fade-kf',
        }),
      );
    }
  }

  function idiNaStol(partijaId: string, deadlineIso?: string) {
    if (!partijaId) return;
    ocistiSveUlaze();
    pokretanjeUTijeku = true;
    jeUPartiji = true;
    dodijeljenaPartijaId = partijaId;
    greskaPrijelaza = null;
    // Trajna soba ostaje u historyju — legitimni povratak u lobby (#208).
    idiNaPartiju(partijaId, {
      izvor: 'privatna_soba',
      ...(deadlineIso ? { deadlineIso } : {}),
      onGreska: () => {
        // Match već trči — Započni zaključan preko dodijeljenaPartijaId.
        // jeUPartiji=false tek nakon greške (mid-goto i dalje match-safe);
        // eksplicitni Izađi → onDestroy emitira soba:izadji nakon uspješnog unmounta.
        if (!dodijeljenaPartijaId) return;
        jeUPartiji = false;
        pokretanjeUTijeku = false;
        greskaPrijelaza =
          'Prijelaz na partiju nije uspio. Možeš nastaviti u dodijeljenu partiju ili izaći.';
      },
    });
  }

  function nastaviDodijeljenuPartiju() {
    if (!dodijeljenaPartijaId || izlazakUTijeku) return;
    idiNaStol(dodijeljenaPartijaId);
  }

  function izadjiIzLobbyja() {
    if (izlazakUTijeku) return;
    izlazakUTijeku = true;
    // Stabilni leave: soba:izadji tek u onDestroy nakon uspješnog unmounta.
    // Rani emit bi orphan-ao SOBA_PREFIX ako goto padne; zato ostajemo subscribed
    // i zadržavamo recovery lock (Započni ne oživi) dok smo na stranici.
    jeUPartiji = false;
    void goto('/').catch(() => {
      izlazakUTijeku = false;
    });
  }

  onMount(() => {
    preloadKodaRutePartije();
    zagrijGameplayZvukove();
    const socket = dohvatiSocket();

    const naStanjeSobe = (novoStanje: StanjePrivatneSobe) => {
      const bioUTijeku = stanjeSobe?.status === 'u_tijeku';
      const bioBezStanja = stanjeSobe === null;
      stanjeSobe = novoStanje;
      greska = null;
      // Soft grešku (npr. UPIS_PARTIJE_NEUSPJEO) ne briši kad se lobby vraća u čekanje
      // nakon neuspjelog starta — emitirajStanje inače pregazi poruku.
      if (novoStanje.status === 'u_tijeku' || !bioUTijeku) {
        obavijest = null;
      }
      // Povratak / reconnect dok partija trči: obnovi Nastavi iz serverskog partijaId.
      if (
        novoStanje.status === 'u_tijeku' &&
        novoStanje.partijaId &&
        !jeUPartiji
      ) {
        dodijeljenaPartijaId = novoStanje.partijaId;
        pokretanjeUTijeku = false;
        if (!greskaPrijelaza) {
          greskaPrijelaza =
            'Partija je u tijeku. Možeš nastaviti u dodijeljenu partiju ili izaći.';
        }
      }
      // Lobby opet u čekanju (neuspješan start ili kraj partije) — otključaj Započni.
      if (novoStanje.status === 'cekanje' && bioUTijeku) {
        jeUPartiji = false;
        pokretanjeUTijeku = false;
        dodijeljenaPartijaId = null;
        greskaPrijelaza = null;
        izlazakUTijeku = false;
        // Novi ciklus čekanja nakon partije — nova baseline bez join animacije svih.
        clanBaseline = null;
        lobbyUlazPotrosen = false;
      }

      if (novoStanje.status === 'cekanje') {
        const diff = obradiClanDiff(
          clanBaseline,
          novoStanje.clanovi.map((clan) => clan.igracId),
        );
        clanBaseline = diff.baseline;
        if (diff.jePrviSnapshot || bioBezStanja) {
          void pokreniUlazLobbyja();
        } else if (diff.noviIds.length > 0) {
          void animirajNoveClanove(diff.noviIds);
        }
      }
    };

    const naGresku = (p: { kod?: string; poruka: string }) => {
      if (p.kod === 'EMAIL_NIJE_POTVRDEN') {
        void goto('/potvrdi-email');
        return;
      }
      // Terminalne greške (soba nestala / izbačen / partija u tijeku) — overlay,
      // čak i ako UI još drži zastarjelo stanje nakon disconnecta.
      if (
        p.kod === 'SOBA_NE_POSTOJI' ||
        p.kod === 'IZBACEN_IZ_SOBE' ||
        p.kod === 'SOBA_U_TIJEKU'
      ) {
        stanjeSobe = null;
        resetirajVizualniLobby();
        obavijest = null;
        greska = p.poruka;
        return;
      }
      // VEC_U_SOBI: igrač je već u sobi (npr. race nakon retryja na kreiraj).
      // Ne terminalni overlay — „početna” bi emitala soba:izadji i zatvorila sobu.
      if (p.kod === 'VEC_U_SOBI') {
        if (stanjeSobe) obavijest = p.poruka;
        return;
      }
      // Dok smo u lobbyju, greške (pokreni, kick…) ostaju inline — terminalni overlay
      // bi preko „početna” zatvorio sobu za sve.
      if (stanjeSobe) {
        obavijest = p.poruka;
        if (!jeUPartiji) pokretanjeUTijeku = false;
        return;
      }
      greska = p.poruka;
    };

    const naPocetak = (payload: PocetakPartije) => {
      // Client Ready: pocetakIso može biti null u fazi pripreme — navigacija tek s ISO rokom.
      idiNaStol(payload.partijaId, payload.pocetakIso ?? undefined);
    };

    const naVlasnikNapustio = () => {
      greska = 'Vlasnik je napustio sobu. Soba je zatvorena.';
      stanjeSobe = null;
      resetirajVizualniLobby();
    };

    const naIzbacen = () => {
      greska = 'Vlasnik te je izbacio iz sobe.';
      stanjeSobe = null;
      resetirajVizualniLobby();
    };

    const udjiUSobu = () => {
      socket.emit('soba:udji', { kod: kodSobe });
    };

    socket.on('soba:stanje', naStanjeSobe);
    socket.on('greska', naGresku);
    socket.on('partija:pocetak', naPocetak);
    socket.on('soba:vlasnik-napustio', naVlasnikNapustio);
    socket.on('soba:izbacen', naIzbacen);
    socket.on('connect', udjiUSobu);

    aktivirajAudio();
    if (socket.connected) udjiUSobu();

    return () => {
      socket.off('connect', udjiUSobu);
      socket.off('soba:stanje', naStanjeSobe);
      socket.off('greska', naGresku);
      socket.off('partija:pocetak', naPocetak);
      socket.off('soba:vlasnik-napustio', naVlasnikNapustio);
      socket.off('soba:izbacen', naIzbacen);
    };
  });

  onDestroy(() => {
    ocistiSveUlaze();
    // Leave samo na unmount kad ne idemo u partiju (Izađi / obični izlaz / recovery).
    // Mid-goto drži jeUPartiji pa ne emitira; uspješan idiNaPartiju također.
    if (!jeUPartiji) {
      const socket = dohvatiSocket();
      socket.emit('soba:izadji');
    }
  });

  async function kopirajLink() {
    try {
      const link = `${window.location.origin}/soba/${kodSobe}`;
      await navigator.clipboard.writeText(link);
      kopirano = true;
      zabiljeziUmamiDogadjaj('privatna-soba-link-kopiran');
      setTimeout(() => (kopirano = false), 2500);
    } catch {
      kopirano = false;
    }
  }

  function pokreniIgru() {
    if (!jeVlasnik || pokretanjeUTijeku || dodijeljenaPartijaId || !mozePokrenuti) return;
    pokretanjeUTijeku = true;
    const socket = dohvatiSocket();
    socket.emit('soba:pokreni');
  }

  function izbaciClana(igracId: string) {
    if (!jeVlasnik || !stanjeSobe || stanjeSobe.status !== 'cekanje') return;
    const socket = dohvatiSocket();
    socket.emit('soba:izbaci', { igracId });
  }
</script>

<svelte:head>
  <title>Privatna čekaonica | Kaladont</title>
</svelte:head>

<main class="cekaonica-sobe">
  {#if greska}
    <div class="okvir-greska">
      <p role="alert" class="greska">{greska}</p>
      <a href="/" class="spremnik-link">Vrati se na početnu</a>
    </div>
  {:else if stanjeSobe}
    <header class="zaglavlje-cekaonice" bind:this={zaglavljeEl}>
      <div>
        <span class="oznaka-koda">Kod sobe: <strong>{kodSobe}</strong></span>
        <h1 class="page-title">Privatna čekaonica</h1>
      </div>

      <button type="button" class="kopiraj-gumb animacija-pritisak" onclick={kopirajLink}>
        {kopirano ? '✓ Link je kopiran!' : '🔗 Kopiraj link za poziv'}
      </button>
    </header>

    <div class="mrezica-cekaonice">
      <section class="kartica clanovi-sekcija" bind:this={clanoviSekcijaEl}>
        <h2>Prijavljeni igrači ({stanjeSobe.clanovi.length} / 8)</h2>

        <div class="clanovi-lista" bind:this={clanoviListaEl}>
          {#each stanjeSobe.clanovi as clan (clan.igracId)}
            <div
              class="clan-redak"
              class:clan-odspojen={clan.privremenoOdspojen}
              data-igrac-id={clan.igracId}
            >
              <Avatar avatarId={clan.avatarId} avatarConfig={clan.avatarConfig} avatarSlikaHash={clan.avatarSlikaHash} rang={clan.rang} gost={clan.jeGost} velicina={48} />
              <div class="clan-info">
                <span class="clan-ime">{clan.nadimak}</span>
                <span class="clan-rang">{clan.rang ?? 'Piskaralo'} <span aria-hidden="true">|</span> LVL {clan.razina}</span>
                {#if clan.jeVlasnik}
                  <span class="vlasnik-bedz">Vlasnik sobe</span>
                {/if}
                {#if clan.privremenoOdspojen}
                  <span class="odspojen-oznaka">Privremeno odspojen</span>
                {/if}
              </div>
              <div class="clan-desno">
                <div class="clan-rezultat">
                  <span class="pobjede-broj">{clan.pobjedeUSobi} pob.</span>
                  <span class="bodovi-broj">({clan.bodoviUSobi} bod.)</span>
                </div>
                {#if jeVlasnik && !clan.jeVlasnik && stanjeSobe.status === 'cekanje'}
                  <button
                    type="button"
                    class="izbaci-gumb animacija-pritisak"
                    onclick={() => izbaciClana(clan.igracId)}
                  >
                    Izbaci
                  </button>
                {/if}
              </div>
            </div>
          {/each}
        </div>

        <div class="akcija-sekcija">
          {#if greskaPrijelaza && dodijeljenaPartijaId}
            <p role="alert" class="lobby-obavijest" data-testid="soba-prijelaz-greska">
              {greskaPrijelaza}
            </p>
            <div class="akcije-prijelaza">
              <button
                type="button"
                class="glavni-gumb animacija-pritisak"
                data-testid="soba-nastavi-partiju"
                disabled={izlazakUTijeku}
                onclick={nastaviDodijeljenuPartiju}
              >
                Nastavi u partiju
              </button>
              <button
                type="button"
                class="sporedni-gumb animacija-pritisak"
                data-testid="soba-izadji-prijelaz"
                disabled={izlazakUTijeku}
                onclick={izadjiIzLobbyja}
              >
                Izađi
              </button>
            </div>
          {:else}
            {#if obavijest}
              <p role="alert" class="lobby-obavijest">{obavijest}</p>
            {/if}
            {#if jeVlasnik}
              <button
                type="button"
                class="glavni-gumb animacija-pritisak"
                disabled={!mozePokrenuti || pokretanjeUTijeku}
                onclick={pokreniIgru}
              >
                {stanjeSobe.clanovi.length < 2
                  ? 'Čekaju se igrači (min. 2)...'
                  : imaOdspojenogClana
                    ? 'Čeka se povratak igrača...'
                    : 'Započni igru'}
              </button>
            {:else}
              <p class="cekanje-tekst">Čekanje da vlasnik sobe započne igru...</p>
            {/if}
          {/if}
        </div>
      </section>

      <section class="kartica pravila-sekcija" bind:this={pravilaSekcijaEl}>
          <h2>🏆 Ljestvica sobe</h2>
          <table class="ljestvica-tablica tablica-mobilni-retci">
            <thead>
              <tr><th scope="col">Mjesto</th><th scope="col">Igrač</th><th scope="col">Pobjede</th><th scope="col">Bodovi</th></tr>
            </thead>
            <tbody>
              {#each stanjeSobe.clanovi as clan, i (clan.igracId)}
                <tr class:vodeci={i === 0 && (clan.bodoviUSobi > 0 || clan.pobjedeUSobi > 0)}>
                  <td data-label="Mjesto">{i === 0 && (clan.bodoviUSobi > 0 || clan.pobjedeUSobi > 0) ? '👑 1.' : `${i + 1}.`}</td>
                  <th scope="row"><strong>{clan.nadimak}</strong></th>
                  <td data-label="Pobjede">{clan.pobjedeUSobi}</td>
                  <td class="istaknuto" data-label="Bodovi">{clan.bodoviUSobi}</td>
                </tr>
              {/each}
            </tbody>
          </table>

        <h2>Pravila ove sobe</h2>
        <ul class="lista-pravila">
          <li>
            <strong>Pravilnik:</strong>
            {nazivPravilnika(stanjeSobe.postavke.pravila ?? ZADANI_PRAVILNIK)}
          </li>
          <li>
            <strong>Bodovanje eliminacija:</strong>
            {stanjeSobe.postavke.eliminacijskiBodovi ? '+1 bod po eliminaciji' : 'Samo pobjeda (2 boda)'}
          </li>
          <li>
            <strong>Tajmer poteza:</strong>
            {stanjeSobe.postavke.trajanjePotezaSek > 0
              ? `${stanjeSobe.postavke.trajanjePotezaSek} sekundi`
              : 'Bez tajmera (isključeno)'}
          </li>
          <li>
            <strong>Dopuštene vrste riječi:</strong>
            <div class="tagovi-vrsta">
              {#each stanjeSobe.postavke.dopusteneVrste as vrsta (vrsta)}
                <span class="vrsta-tag">{OZNACI_VRSTA[vrsta]}</span>
              {/each}
            </div>
          </li>
          <li class="napomena-bodovi">
            💡 <em>Ova igra je prijateljska i ne utječe na bodove niti ljestvicu.</em>
          </li>
        </ul>
      </section>
    </div>
  {:else}
    <p>Spajanje u sobu...</p>
  {/if}
</main>

<style>
  .cekaonica-sobe {
    max-width: 720px;
    padding: 24px 0;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .zaglavlje-cekaonice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 16px;
    background: var(--boja-povrsina);
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica);
    padding: 20px;
    box-shadow: var(--sjena-suptilna);
  }

  .oznaka-koda {
    font-size: var(--tekst-sitni);
    color: var(--boja-tekst-sekundarni);
  }

  .page-title {
    margin-top: 4px;
  }

  .kopiraj-gumb {
    background: var(--boja-cta-pozadina);
    border: 2px solid var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    font-weight: 700;
    padding: 10px 20px;
    border-radius: var(--radijus-kontrola);
    cursor: pointer;
    font-size: var(--tekst-sitni);
  }

  .mrezica-cekaonice {
    display: grid;
    grid-template-columns: 1fr;
    gap: 20px;
  }

  @media (min-width: 1000px) {
    .mrezica-cekaonice {
      grid-template-columns: 3fr 2fr;
    }
  }

  .kartica {
    background: var(--boja-povrsina);
    border: 1px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica);
    padding: 20px;
    box-shadow: var(--sjena-suptilna);
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .kartica h2 {
    font-size: var(--naslov-3);
    margin: 0;
  }

  .clanovi-lista {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .clan-redak {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    border-radius: 12px;
    background: var(--boja-povrsina-2);
  }

  .clan-redak.clan-odspojen {
    opacity: 0.72;
  }

  .odspojen-oznaka {
    display: inline-block;
    margin-top: 2px;
    font-size: var(--tekst-sitni);
    color: var(--boja-tekst-sekundarni);
    font-style: italic;
  }

  .clan-desno {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-left: auto;
  }

  .clan-rezultat {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    font-size: var(--tekst-sitni);
  }

  .izbaci-gumb {
    background: transparent;
    border: 1px solid var(--boja-obrub);
    color: var(--boja-poraz-tekst);
    font-weight: 600;
    font-size: 12px;
    padding: 6px 10px;
    border-radius: var(--radijus-kontrola);
    cursor: pointer;
    white-space: nowrap;
  }

  .izbaci-gumb:hover {
    background: var(--boja-povrsina);
  }

  .pobjede-broj {
    font-weight: 700;
    color: var(--boja-tekst-naslov);
  }

  .bodovi-broj {
    color: var(--boja-tekst-sekundarni);
  }

    .ljestvica-tablica {
      width: 100%;
      border-collapse: collapse;
      font-size: var(--tekst-sitni);
    }

    .ljestvica-tablica th,
    .ljestvica-tablica td {
      padding: 8px 4px;
      border-bottom: 1px solid var(--boja-obrub);
      text-align: right;
    }

    .ljestvica-tablica th:nth-child(2),
    .ljestvica-tablica td:nth-child(2) {
      text-align: left;
    }

    .ljestvica-tablica th {
      color: var(--boja-tekst-sekundarni);
      font-weight: 600;
    }

    .ljestvica-tablica tbody tr.vodeci {
      background: var(--boja-zlato-pozadina);
    }

    .ljestvica-tablica .istaknuto {
      color: var(--boja-isticanje-tekst);
      font-weight: 700;
  }

  @media (max-width: 999px) {
    .ljestvica-tablica tbody tr { display: grid; grid-template-columns: auto minmax(0, 1fr); }
    .ljestvica-tablica tbody th, .ljestvica-tablica tbody td { padding: 5px 0; }
    .ljestvica-tablica tbody th { align-self: center; color: var(--boja-tekst-osnovni); }
    .ljestvica-tablica tbody td:first-child { align-self: center; padding-right: 12px; }
    .ljestvica-tablica tbody td:not(:first-child) { grid-column: 1 / -1; }
  }

  .clan-info {
    display: flex;
    flex-direction: column;
  }

  .clan-ime {
    font-weight: 700;
  }

  .clan-rang {
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  .vlasnik-bedz {
    font-size: 11px;
    color: var(--boja-isticanje-tekst);
    font-weight: 700;
  }

  .akcija-sekcija {
    margin-top: 8px;
  }

  .lobby-obavijest {
    margin: 0 0 10px;
    color: var(--boja-poraz-tekst);
    font-weight: 700;
    font-size: var(--tekst-sitni);
    text-align: center;
  }

  .akcije-prijelaza {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .glavni-gumb {
    font-family: var(--font-naslov);
    font-size: 20px;
    letter-spacing: 1px;
    font-weight: 700;
    border: none;
    border-radius: var(--radijus-kontrola);
    padding: 12px 28px;
    background: var(--boja-cta-pozadina);
    color: var(--boja-cta-tekst);
    cursor: pointer;
    width: 100%;
  }

  .glavni-gumb:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .sporedni-gumb {
    font-family: var(--font-naslov);
    font-size: 16px;
    letter-spacing: 0.5px;
    font-weight: 700;
    border: 1px solid var(--boja-rub);
    border-radius: var(--radijus-kontrola);
    padding: 10px 28px;
    background: transparent;
    color: var(--boja-tekst-osnovni);
    cursor: pointer;
    width: 100%;
  }

  .cekanje-tekst,
  .odbrojavanje-tekst {
    margin: 0;
    font-weight: 600;
    color: var(--boja-tekst-sekundarni);
    text-align: center;
  }

  .odbrojavanje-tekst {
    color: var(--boja-isticanje-slova);
    font-family: var(--font-naslov);
    font-size: var(--tekst-baza);
  }

  .lista-pravila {
    list-style: none;
    padding: 0;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
    font-size: var(--tekst-sitni);
  }

  .tagovi-vrsta {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }

  .vrsta-tag {
    background: var(--boja-povrsina-2);
    border: 1px solid var(--boja-obrub);
    padding: 2px 8px;
    border-radius: 4px;
    font-weight: 600;
    font-size: 12px;
  }

  .napomena-bodovi {
    color: var(--boja-tekst-sekundarni);
    border-top: 1px solid var(--boja-obrub);
    padding-top: 10px;
    margin-top: 6px;
  }

  .okvir-greska {
    background: var(--boja-povrsina);
    padding: 24px;
    border-radius: var(--radijus-kartica);
    box-shadow: var(--sjena-suptilna);
  }

  .greska {
    color: var(--boja-poraz-tekst);
    font-weight: 700;
  }

  .spremnik-link {
    color: var(--boja-tekst-naslov);
    font-weight: 700;
  }
</style>