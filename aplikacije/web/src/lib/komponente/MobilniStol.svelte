<script lang="ts">
  /**
   * Kompaktni mobilni stol (C05) — prezentacija sjedala i statusa.
   * Bez storeova / socketa; roditelj šalje već lokalno poredana sjedala.
   */
  import MobilnoSjedalo from '$lib/komponente/MobilnoSjedalo.svelte';
  import {
    brojStupacaMobilnogStola,
    dopuniCelijeSjedala,
    izvediUloguSjedala,
    type MobilnoSjedaloPodaci,
    type UlogaSjedala,
  } from '$lib/mobilni-stol.js';

  type HasFn = { has: (id: string) => boolean };

  interface Props {
    sjedala: Array<MobilnoSjedaloPodaci | null>;
    brojStupaca: 2 | 3 | 4 | number;
    mojIgracId: string | null;
    aktivniIgracId: string | null;
    fazaAktivnogPrikaza: boolean;
    eliminiranIds: ReadonlySet<string> | readonly string[];
    timerKontekst: {
      istekIso: string | null;
      serverVrijemeIso: string;
      trajanjeSek: number | null;
      partijaId: string;
      turnToken: string | null;
    };
    /** Pred-istek SFX — isti signal kao desktop TimerPrsten. */
    lokalniNaPotezuZaPredIstek?: boolean;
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
    timerKontekst,
    lokalniNaPotezuZaPredIstek = false,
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

  const stupci = $derived(brojStupacaMobilnogStola(brojStupaca));

  const dimenzije = $derived.by(() => {
    if (stupci === 2) {
      return { avatar: 64, omot: 76, gap: 8, fontStatus: 20, fontNadimak: 20 };
    }
    if (stupci === 3) {
      return { avatar: 60, omot: 72, gap: 6, fontStatus: 18, fontNadimak: 18 };
    }
    return { avatar: 56, omot: 68, gap: 4, fontStatus: 16, fontNadimak: 16 };
  });

  // Više redova (>4 igrača, 3–4 stupca) traži zračniji razmak među sjedalima.
  const jeViseRedova = $derived(sjedala.length > stupci);
  const razmakRedova = $derived(jeViseRedova ? Math.max(dimenzije.gap + 8, 14) : dimenzije.gap);

  function imaId(kolekcija: ReadonlySet<string> | HasFn | readonly string[], id: string): boolean {
    if (Array.isArray(kolekcija)) return kolekcija.includes(id);
    return (kolekcija as HasFn).has(id);
  }

  function jeEliminiran(igracId: string | null | undefined): boolean {
    if (!igracId) return false;
    return imaId(eliminiranIds, igracId);
  }

  const celije = $derived(dopuniCelijeSjedala(sjedala, stupci));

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
      };
    });
  });

  const stilKorijena = $derived(
    [
      `--ms-avatar:${dimenzije.avatar}px`,
      `--ms-omot:${dimenzije.omot}px`,
      `--ms-gap:${dimenzije.gap}px`,
      `--ms-gap-redova:${razmakRedova}px`,
      `--ms-font-status:${dimenzije.fontStatus}px`,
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
  <div
    class="mobilni-stol__mreza"
    style:grid-template-columns="repeat({stupci}, minmax(0, 1fr))"
    style:row-gap="var(--ms-gap-redova)"
    style:column-gap="var(--ms-gap)"
  >
    {#each metaCelija as celija (celija.sjedalo?.igracId ?? `prazno-${celija.indeks}`)}
      <div class="mobilni-stol__celija" data-indeks={celija.indeks}>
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
        <MobilnoSjedalo
          uloga={celija.uloga}
          sjedalo={celija.sjedalo}
          jeLokalni={Boolean(celija.sjedalo && celija.sjedalo.igracId === mojIgracId)}
          velicinaAvatar={dimenzije.avatar}
          velicinaOmot={dimenzije.omot}
          timer={celija.timer}
          {lokalniNaPotezuZaPredIstek}
          vanjskaSlika={celija.vanjskaSlika}
          prijavaOtvorena={celija.prijavaOtvorena}
          mozePrijaviti={celija.mozePrijaviti}
          prijavaDisabled={celija.prijavaDisabled}
          prijavaLabela={celija.prijavaLabela}
          rubLijevo={celija.indeks % stupci === 0}
          rubDesno={celija.indeks % stupci === stupci - 1}
          onOtvoriPrijavu={(event) => {
            if (celija.sjedalo) onOtvoriPrijavu(celija.sjedalo.igracId, event);
          }}
          onPrijavi={() => {
            if (celija.sjedalo) onPrijavi(celija.sjedalo.igracId);
          }}
          {promijeniNemirAvatara}
        />
      </div>
    {/each}
  </div>

</div>

<style>
  .mobilni-stol {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    --ms-font-nadimak: 18px;
    --ms-linija-status: calc(var(--ms-font-status, 18px) * 1.2);
  }

  /* Jedna mreža: status + sjedalo dijele istu ćeliju; razmak među redovima je --ms-gap-redova. */
  .mobilni-stol__mreza {
    display: grid;
    width: 100%;
    min-width: 0;
  }

  .mobilni-stol__celija {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-width: 0;
  }

  .mobilni-stol__status-celija {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-end;
    min-width: 0;
    min-height: var(--ms-linija-status);
    text-align: center;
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
</style>