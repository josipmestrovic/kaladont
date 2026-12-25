<script lang="ts">
  /**
   * Jedno sjedalo kompaktnog mobilnog stola (C05) — samo prezentacija.
   */
  import Avatar from '$lib/komponente/Avatar.svelte';
  import NadimakBota from '$lib/komponente/NadimakBota.svelte';
  import TimerPrsten from '$lib/komponente/TimerPrsten.svelte';
  import type { MobilnoSjedaloPodaci, UlogaSjedala } from '$lib/mobilni-stol.js';
  import { prikazImenaIgraca, PRIKAZ_BOTA } from '$lib/prikaz-imena.js';

  interface Props {
    uloga: UlogaSjedala;
    sjedalo: MobilnoSjedaloPodaci | null;
    jeLokalni: boolean;
    velicinaAvatar: number;
    velicinaOmot: number;
    timer: null | {
      istekIso: string;
      serverVrijemeIso: string;
      trajanjeSek: number;
      partijaId: string;
      turnToken: string | null;
    };
    statusTekst?: string | null;
    timerPojacan?: boolean;
    /** Pred-istek SFX: lokalni je na potezu / autor dokaza — ne „ovo je moje sjedalo”. */
    lokalniNaPotezuZaPredIstek?: boolean;
    vanjskaSlika: string | null;
    prijavaOtvorena: boolean;
    mozePrijaviti: boolean;
    prijavaDisabled: boolean;
    prijavaLabela: string;
    onOtvoriPrijavu?: (e: MouseEvent) => void;
    onPrijavi?: () => void;
    promijeniNemirAvatara?: (n: boolean) => void;
    rubLijevo?: boolean;
    rubDesno?: boolean;
  }

  const {
    uloga,
    sjedalo,
    jeLokalni,
    velicinaAvatar,
    velicinaOmot,
    timer = null,
    statusTekst = null,
    timerPojacan = false,
    lokalniNaPotezuZaPredIstek = false,
    vanjskaSlika = null,
    prijavaOtvorena = false,
    mozePrijaviti = false,
    prijavaDisabled = false,
    prijavaLabela = 'Prijavi',
    onOtvoriPrijavu,
    onPrijavi,
    promijeniNemirAvatara,
    rubLijevo = false,
    rubDesno = false,
  }: Props = $props();

  const puniNadimak = $derived(
    sjedalo
      ? prikazImenaIgraca(sjedalo.jeBot, sjedalo.nadimak)
      : '',
  );

  const prikaziRangBorder = $derived(uloga === 'neaktivni' || uloga === 'eliminiran');
  const imaStatickiPrsten = $derived(uloga === 'aktivan-bot' || uloga === 'aktivan-staticki');
  const prikaziTimer = $derived(uloga === 'aktivan-timer' && timer !== null);

  function klikOtvoriPrijavu(event: MouseEvent) {
    onOtvoriPrijavu?.(event);
  }

  function klikPrijavi() {
    onPrijavi?.();
  }
</script>

{#snippet sadrzajSjedala()}
  <span class="mobilno-sjedalo__avatar-s-bubbleom">
    <span
      class={[
        'mobilno-sjedalo__avatar-omot',
        { 'staticki-prsten': imaStatickiPrsten, eliminiran: uloga === 'eliminiran' },
      ]}
      style:width="{velicinaOmot}px"
      style:height="{velicinaOmot}px"
    >
      {#if sjedalo}
        <Avatar
          avatarId={sjedalo.avatarId}
          avatarConfig={sjedalo.avatarConfig}
          avatarSlikaHash={sjedalo.jeBot ? null : sjedalo.avatarSlikaHash}
          rang={sjedalo.rang}
          gost={sjedalo.jeGost}
          velicina={velicinaAvatar}
          {prikaziRangBorder}
          {vanjskaSlika}
          opisSlike={sjedalo.jeBot ? PRIKAZ_BOTA : null}
        />
      {/if}
      {#if prikaziTimer && timer}
        {#key `${timer.partijaId}:${timer.turnToken ?? ''}:${timer.istekIso}`}
          <TimerPrsten
            istekIso={timer.istekIso}
            serverVrijemeIso={timer.serverVrijemeIso}
            trajanjeSek={timer.trajanjeSek}
            velicina={velicinaOmot}
            partijaId={timer.partijaId}
            turnToken={timer.turnToken}
            lokalniNaPotezu={lokalniNaPotezuZaPredIstek}
            {promijeniNemirAvatara}
            varijanta="mobilni-prekrov"
            pojacan={timerPojacan}
          />
        {/key}
      {/if}
    </span>
  </span>
  <span
    class="mobilno-sjedalo__status"
    data-testid={statusTekst ? 'mobilni-sjedalo-status' : undefined}
    aria-hidden={statusTekst ? undefined : 'true'}
  >{statusTekst ?? ''}</span>
  {#if sjedalo}
    <span
      class={['mobilno-sjedalo__ime', { aktivno: uloga.startsWith('aktivan-') }]}
      title={puniNadimak}
    >
      <span class="mobilno-sjedalo__redak-imena">
        {#if sjedalo.jeBot}
          <span class="mobilno-sjedalo__nadimak"><NadimakBota nadimak={sjedalo.nadimak} /></span>
        {:else}
          <span class="mobilno-sjedalo__nadimak">{sjedalo.nadimak}</span>
        {/if}
        {#if jeLokalni && sjedalo.jeGost}
          <span class="mobilno-sjedalo__ti" aria-label="To si ti">TI</span>
        {/if}
      </span>
    </span>
  {/if}
{/snippet}

{#if uloga === 'prazno' || !sjedalo}
  <div
    class="mobilno-sjedalo mobilno-sjedalo--prazno"
    data-testid="mobilno-sjedalo"
    data-uloga="prazno"
    aria-hidden="true"
  >
    <span
      class="mobilno-sjedalo__avatar-omot mobilno-sjedalo__avatar-omot--prazno"
      style:width="{velicinaOmot}px"
      style:height="{velicinaOmot}px"
    ></span>
  </div>
{:else if mozePrijaviti}
  <div
    class={['mobilno-sjedalo', { 'izbornik-otvoren': prijavaOtvorena }]}
    data-testid="mobilno-sjedalo"
    data-igrac-id={sjedalo.igracId}
    data-uloga={uloga}
  >
    <button
      type="button"
      class="mobilno-sjedalo__gumb"
      aria-label={`Opcije za ${puniNadimak}`}
      aria-haspopup="menu"
      aria-expanded={prijavaOtvorena}
      onclick={klikOtvoriPrijavu}
    >
      {@render sadrzajSjedala()}
    </button>
    {#if prijavaOtvorena}
      <div
        class={[
          'izbornik-prijave-igraca',
          { 'rub-lijevo': rubLijevo, 'rub-desno': rubDesno },
        ]}
        role="menu"
        aria-label="Prijava igrača"
      >
        <button type="button" role="menuitem" disabled={prijavaDisabled} onclick={klikPrijavi}>
          {prijavaLabela}
        </button>
      </div>
    {/if}
  </div>
{:else}
  <div
    class="mobilno-sjedalo"
    data-testid="mobilno-sjedalo"
    data-igrac-id={sjedalo.igracId}
    data-uloga={uloga}
  >
    {@render sadrzajSjedala()}
  </div>
{/if}

<style>
  .mobilno-sjedalo {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 0;
    width: 100%;
  }

  .mobilno-sjedalo.izbornik-otvoren {
    z-index: 20;
  }

  .mobilno-sjedalo__gumb {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 100%;
    min-width: 0;
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }

  .mobilno-sjedalo__avatar-s-bubbleom {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
  }

  .mobilno-sjedalo__avatar-omot {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    border-radius: 50%;
  }

  .mobilno-sjedalo__avatar-omot.staticki-prsten {
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--boja-isticanje-slova) 40%, transparent);
  }

  .mobilno-sjedalo__avatar-omot.eliminiran {
    opacity: 0.45;
  }

  .mobilno-sjedalo__avatar-omot--prazno {
    border: 2px dashed color-mix(in srgb, var(--boja-obrub-jaci) 55%, transparent);
    background: color-mix(in srgb, var(--boja-povrsina) 40%, transparent);
  }

  .mobilno-sjedalo__status {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    /* Jedna linija na svakom sjedalu: visina i imena ostaju poravnati kad se labela pojavi. */
    min-height: 1.15em;
    color: var(--boja-isticanje-slova);
    font-size: clamp(7px, 2.4vw, 10px);
    font-weight: 800;
    letter-spacing: 0.02em;
    line-height: 1.15;
    text-align: center;
    white-space: nowrap;
  }

  .mobilno-sjedalo__ime {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
    text-align: center;
    font-size: var(--ms-font-nadimak, 18px);
    font-weight: 600;
    line-height: 1.2;
    color: var(--boja-tekst-osnovni);
  }

  .mobilno-sjedalo__ime.aktivno {
    color: var(--boja-isticanje-slova);
  }

  .mobilno-sjedalo__redak-imena {
    display: inline-flex;
    max-width: 100%;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 0;
  }

  .mobilno-sjedalo__nadimak {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .mobilno-sjedalo__ti {
    flex: none;
    display: inline-block;
    padding: 2px 5px;
    border: 1px solid var(--boja-isticanje-slova);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-isticanje-slova);
    color: #1a1815;
    font-size: 10px;
    font-weight: 700;
    line-height: 1;
    letter-spacing: 0.04em;
  }

  .izbornik-prijave-igraca {
    position: absolute;
    top: calc(100% - 2px);
    left: 50%;
    z-index: 20;
    transform: translateX(-50%);
    box-sizing: border-box;
    width: max-content;
    max-width: min(11rem, calc(100vw - 16px));
    min-width: min(11rem, 100%);
    padding: 4px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: var(--radijus-kontrola);
    background: var(--boja-povrsina);
    box-shadow: var(--sjena-suptilna);
  }

  .izbornik-prijave-igraca.rub-lijevo {
    left: 0;
    right: auto;
    transform: none;
  }

  .izbornik-prijave-igraca.rub-desno {
    left: auto;
    right: 0;
    transform: none;
  }

  .izbornik-prijave-igraca button {
    width: 100%;
    padding: 8px 10px;
    border: none;
    border-radius: var(--radijus-kontrola);
    background: transparent;
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }

  .izbornik-prijave-igraca button:hover:not(:disabled) {
    background: color-mix(in srgb, var(--boja-isticanje-slova) 18%, transparent);
  }

  .izbornik-prijave-igraca button:disabled {
    opacity: 0.65;
    cursor: default;
  }
</style>
