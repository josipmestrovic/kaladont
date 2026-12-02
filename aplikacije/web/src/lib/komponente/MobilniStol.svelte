<script lang="ts">
  /**
   * Kompaktni mobilni stol (C05) — prezentacija sjedala, statusa, bubblea i trenutne riječi.
   * Bez storeova / socketa; roditelj šalje već lokalno poredana sjedala.
   */
  import MobilnaTrenutnaRijec from '$lib/komponente/MobilnaTrenutnaRijec.svelte';
  import MobilnoSjedalo from '$lib/komponente/MobilnoSjedalo.svelte';
  import {
    dopuniCelijeSjedala,
    duljinaGrafema,
    izvediUloguSjedala,
    type MobilnoSjedaloPodaci,
    type UlogaSjedala,
    trebaSiromiBubbleRed,
  } from '$lib/mobilni-stol.js';

  type HasFn = { has: (id: string) => boolean };

  interface Props {
    sjedala: Array<MobilnoSjedaloPodaci | null>;
    brojStupaca: 2 | 3 | 4 | number;
    mojIgracId: string | null;
    aktivniIgracId: string | null;
    fazaAktivnogPrikaza: boolean;
    eliminiranIds: ReadonlySet<string> | readonly string[];
    bubble: { igracId: string; rijec: string } | null;
    prikazanaRijecTekst: string | null;
    trazenaSlova: string | null;
    timerKontekst: {
      istekIso: string | null;
      serverVrijemeIso: string;
      trajanjeSek: number | null;
      partijaId: string;
      turnToken: string | null;
    };
    izbornikPrijaveIgracaId: string | null;
    prijavljeniIgraci: ReadonlySet<string> | HasFn;
    prijavaUTijeku: ReadonlySet<string> | HasFn;
    onOtvoriPrijavu: (igracId: string, event: MouseEvent) => void;
    onPrijavi: (igracId: string) => void;
    slikaSjedala: (igracId: string, nadimak: string, jeBot: boolean) => string | null;
    promijeniNemirAvatara?: (n: boolean) => void;
    jeTrening: boolean;
    pobjednikId?: string | null;
  }

  const {
    sjedala,
    brojStupaca,
    mojIgracId,
    aktivniIgracId,
    fazaAktivnogPrikaza,
    eliminiranIds,
    bubble,
    prikazanaRijecTekst,
    trazenaSlova,
    timerKontekst,
    izbornikPrijaveIgracaId,
    prijavljeniIgraci,
    prijavaUTijeku,
    onOtvoriPrijavu,
    onPrijavi,
    slikaSjedala,
    promijeniNemirAvatara,
    jeTrening,
    pobjednikId = null,
  }: Props = $props();

  const stupci = $derived(Math.min(4, Math.max(2, Math.floor(brojStupaca))) as 2 | 3 | 4);

  const dimenzije = $derived.by(() => {
    if (stupci === 2) {
      return { avatar: 64, omot: 76, gap: 8, fontStatus: 20, fontBubble: 20, fontNadimak: 20 };
    }
    if (stupci === 3) {
      return { avatar: 60, omot: 72, gap: 6, fontStatus: 18, fontBubble: 20, fontNadimak: 18 };
    }
    return { avatar: 56, omot: 68, gap: 4, fontStatus: 16, fontBubble: 18, fontNadimak: 16 };
  });

  function imaId(kolekcija: ReadonlySet<string> | HasFn | readonly string[], id: string): boolean {
    if (Array.isArray(kolekcija)) return kolekcija.includes(id);
    return (kolekcija as HasFn).has(id);
  }

  function jeEliminiran(igracId: string | null | undefined): boolean {
    if (!igracId) return false;
    return imaId(eliminiranIds, igracId);
  }

  const celije = $derived(dopuniCelijeSjedala(sjedala, stupci));

  const bubbleIndeks = $derived(
    bubble ? celije.findIndex((s) => s?.igracId === bubble.igracId) : -1,
  );

  const siromiBubble = $derived(
    bubble?.rijec
      ? trebaSiromiBubbleRed({
          brojSjedala: stupci,
          duljinaRijeci: duljinaGrafema(bubble.rijec),
        })
      : false,
  );

  type CelijaMeta = {
    sjedalo: MobilnoSjedaloPodaci | null;
    uloga: UlogaSjedala;
    indeks: number;
    statusTekst: string | null;
    statusVrsta: 'na-redu' | 'ispao' | 'pobjednik' | null;
    mozePrijaviti: boolean;
    prijavaOtvorena: boolean;
    prijavaDisabled: boolean;
    prijavaLabela: string;
    timer: null | {
      istekIso: string;
      serverVrijemeIso: string;
      trajanjeSek: number;
      partijaId: string;
      turnToken: string | null;
    };
    vanjskaSlika: string | null;
    lokalniBubble: string | null;
  };

  const metaCelija = $derived.by((): CelijaMeta[] => {
    let timerDodijeljen = false;
    return celije.map((sjedalo, indeks) => {
      if (!sjedalo) {
        return {
          sjedalo: null,
          uloga: 'prazno' as const,
          indeks,
          statusTekst: null,
          statusVrsta: null,
          mozePrijaviti: false,
          prijavaOtvorena: false,
          prijavaDisabled: false,
          prijavaLabela: '',
          timer: null,
          vanjskaSlika: null,
          lokalniBubble: null,
        };
      }

      const eliminiran = jeEliminiran(sjedalo.igracId);
      const aktivan =
        fazaAktivnogPrikaza && !eliminiran && sjedalo.igracId === aktivniIgracId;
      const uloga = izvediUloguSjedala({
        eliminiran,
        aktivan,
        jeBot: sjedalo.jeBot,
        trajanjePotezaSek: timerKontekst.trajanjeSek,
        istekIso: timerKontekst.istekIso,
      });

      let statusTekst: string | null = null;
      let statusVrsta: 'na-redu' | 'ispao' | 'pobjednik' | null = null;
      if (eliminiran) {
        statusTekst = 'Ispao';
        statusVrsta = 'ispao';
      } else if (pobjednikId && sjedalo.igracId === pobjednikId) {
        statusTekst = 'Pobjednik';
        statusVrsta = 'pobjednik';
      } else if (fazaAktivnogPrikaza && aktivan) {
        statusTekst = 'Na redu';
        statusVrsta = 'na-redu';
      }

      const mozePrijaviti =
        !jeTrening &&
        !sjedalo.jeBot &&
        !sjedalo.igracId.startsWith('racunalo-') &&
        sjedalo.igracId !== mojIgracId;

      const prijavljen = imaId(prijavljeniIgraci, sjedalo.igracId);
      const uTijeku = imaId(prijavaUTijeku, sjedalo.igracId);
      const prijavaLabela = prijavljen
        ? 'Prijavljeno'
        : uTijeku
          ? 'Šaljem...'
          : 'Prijavi (pogrdan nadimak)';

      let timer: CelijaMeta['timer'] = null;
      if (
        !timerDodijeljen &&
        uloga === 'aktivan-timer' &&
        timerKontekst.istekIso &&
        (timerKontekst.trajanjeSek ?? 0) > 0
      ) {
        timerDodijeljen = true;
        timer = {
          istekIso: timerKontekst.istekIso,
          serverVrijemeIso: timerKontekst.serverVrijemeIso,
          trajanjeSek: timerKontekst.trajanjeSek!,
          partijaId: timerKontekst.partijaId,
          turnToken: timerKontekst.turnToken,
        };
      }

      const lokalniBubble =
        !siromiBubble && bubble && bubble.igracId === sjedalo.igracId ? bubble.rijec : null;

      return {
        sjedalo,
        uloga,
        indeks,
        statusTekst,
        statusVrsta,
        mozePrijaviti,
        prijavaOtvorena: izbornikPrijaveIgracaId === sjedalo.igracId,
        prijavaDisabled: prijavljen || uTijeku,
        prijavaLabela,
        timer,
        vanjskaSlika: slikaSjedala(sjedalo.igracId, sjedalo.nadimak, sjedalo.jeBot),
        lokalniBubble,
      };
    });
  });

  const stilKorijena = $derived(
    [
      `--ms-avatar:${dimenzije.avatar}px`,
      `--ms-omot:${dimenzije.omot}px`,
      `--ms-gap:${dimenzije.gap}px`,
      `--ms-font-status:${dimenzije.fontStatus}px`,
      `--ms-font-bubble:${dimenzije.fontBubble}px`,
      `--ms-font-nadimak:${dimenzije.fontNadimak}px`,
      `--ms-stupci:${stupci}`,
    ].join(';'),
  );
</script>

<div
  class="mobilni-stol"
  style={stilKorijena}
  data-testid="mobilni-stol"
  data-stupci={stupci}
>
  <div class="mobilni-stol__pojas">
    {#if siromiBubble && bubble}
      <div
        class="mobilni-stol__siromi-bubble"
        data-autor={bubbleIndeks >= 0 ? bubbleIndeks : undefined}
        data-autor-id={bubble.igracId}
      >
        <span class="mobilni-stol__bubble-tekst">{bubble.rijec}</span>
        <div
          class="mobilni-stol__mreza mobilni-stol__mreza--bubble-pokazivac"
          style:grid-template-columns="repeat({stupci}, minmax(0, 1fr))"
          aria-hidden="true"
        >
          {#each metaCelija as celija (celija.sjedalo?.igracId ?? `prazno-${celija.indeks}`)}
            <div class="mobilni-stol__bubble-pokazivac-celija" data-indeks={celija.indeks}>
              {#if bubbleIndeks === celija.indeks}
                <span
                  class="mobilni-stol__bubble-pokazivac"
                  data-testid="mobilni-stol-bubble-pokazivac"
                ></span>
              {/if}
            </div>
          {/each}
        </div>
      </div>
      <div
        class="mobilni-stol__mreza mobilni-stol__mreza--status"
        style:grid-template-columns="repeat({stupci}, minmax(0, 1fr))"
      >
        {#each metaCelija as celija (celija.sjedalo?.igracId ?? `prazno-${celija.indeks}`)}
          <div class="mobilni-stol__status-celija" data-indeks={celija.indeks}>
            {#if celija.statusTekst}
              <span
                class={[
                  'mobilni-stol__status',
                  { ispao: celija.statusVrsta === 'ispao', 'na-redu': celija.statusVrsta === 'na-redu' },
                ]}
              >{celija.statusTekst}</span>
            {:else}
              <span class="mobilni-stol__status mobilni-stol__status--prazan" aria-hidden="true"
                >&nbsp;</span
              >
            {/if}
          </div>
        {/each}
      </div>
    {:else}
      <div
        class="mobilni-stol__mreza mobilni-stol__mreza--pojas"
        style:grid-template-columns="repeat({stupci}, minmax(0, 1fr))"
      >
        {#each metaCelija as celija (celija.sjedalo?.igracId ?? `prazno-${celija.indeks}`)}
          <div class="mobilni-stol__pojas-celija" data-indeks={celija.indeks}>
            {#if celija.lokalniBubble}
              <span class="mobilni-stol__bubble-tekst">{celija.lokalniBubble}</span>
            {/if}
            {#if celija.statusTekst}
              <span
                class={[
                  'mobilni-stol__status',
                  { ispao: celija.statusVrsta === 'ispao', 'na-redu': celija.statusVrsta === 'na-redu' },
                ]}
              >{celija.statusTekst}</span>
            {/if}
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <div
    class="mobilni-stol__mreza mobilni-stol__mreza--avatari"
    style:grid-template-columns="repeat({stupci}, minmax(0, 1fr))"
  >
    {#each metaCelija as celija (celija.sjedalo?.igracId ?? `prazno-${celija.indeks}`)}
      <MobilnoSjedalo
        uloga={celija.uloga}
        sjedalo={celija.sjedalo}
        jeLokalni={Boolean(celija.sjedalo && celija.sjedalo.igracId === mojIgracId)}
        velicinaAvatar={dimenzije.avatar}
        velicinaOmot={dimenzije.omot}
        timer={celija.timer}
        vanjskaSlika={celija.vanjskaSlika}
        prijavaOtvorena={celija.prijavaOtvorena}
        mozePrijaviti={celija.mozePrijaviti}
        prijavaDisabled={celija.prijavaDisabled}
        prijavaLabela={celija.prijavaLabela}
        rubLijevo={celija.indeks === 0}
        rubDesno={celija.indeks === stupci - 1}
        onOtvoriPrijavu={(event) => {
          if (celija.sjedalo) onOtvoriPrijavu(celija.sjedalo.igracId, event);
        }}
        onPrijavi={() => {
          if (celija.sjedalo) onPrijavi(celija.sjedalo.igracId);
        }}
        {promijeniNemirAvatara}
      />
    {/each}
  </div>

  <MobilnaTrenutnaRijec rijec={prikazanaRijecTekst} {trazenaSlova} />
</div>

<style>
  .mobilni-stol {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 6px;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    --ms-font-nadimak: 18px;
    --ms-linija-bubble: calc(var(--ms-font-bubble, 20px) * 1.2 + 4px);
    --ms-linija-status: calc(var(--ms-font-status, 18px) * 1.2);
    --ms-pojas-min: calc(var(--ms-linija-bubble) + var(--ms-linija-status) + 2px);
  }

  .mobilni-stol__pojas {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .mobilni-stol__mreza {
    display: grid;
    gap: var(--ms-gap, 6px);
    width: 100%;
    min-width: 0;
  }

  .mobilni-stol__siromi-bubble {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    min-width: 0;
    padding: 2px 6px 0;
    text-align: center;
  }

  .mobilni-stol__mreza--bubble-pokazivac {
    gap: var(--ms-gap, 6px);
    margin-top: 0;
    width: 100%;
  }

  .mobilni-stol__bubble-pokazivac-celija {
    display: flex;
    justify-content: center;
    align-items: flex-start;
    min-height: 6px;
  }

  .mobilni-stol__bubble-pokazivac {
    display: block;
    width: 0;
    height: 0;
    border-left: 6px solid transparent;
    border-right: 6px solid transparent;
    border-top: 6px solid #1a1815;
  }

  .mobilni-stol__pojas-celija,
  .mobilni-stol__status-celija {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    gap: 2px;
    min-width: 0;
    text-align: center;
  }

  .mobilni-stol__pojas-celija {
    min-height: var(--ms-pojas-min);
  }

  .mobilni-stol__status-celija {
    min-height: var(--ms-linija-status);
  }

  .mobilni-stol__bubble-tekst {
    box-sizing: border-box;
    display: inline-block;
    max-width: 100%;
    padding: 2px 6px;
    border-radius: var(--radijus-kontrola);
    background: #1a1815;
    color: var(--boja-krem);
    font-family: var(--font-naslov);
    font-size: var(--ms-font-bubble, 20px);
    font-weight: 700;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .mobilni-stol__status {
    font-size: var(--ms-font-status, 18px);
    font-weight: 700;
    line-height: 1.2;
    color: var(--boja-isticanje-slova);
  }

  .mobilni-stol__status.ispao {
    color: var(--boja-tekst-sekundarni);
    font-weight: 600;
  }

  .mobilni-stol__status--prazan {
    visibility: hidden;
  }

  .mobilni-stol__mreza--avatari {
    align-items: start;
  }
</style>
