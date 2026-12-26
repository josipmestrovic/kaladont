<script lang="ts">
  import type { IzazovDanaDto } from 'zajednicko';
  import { NAZIVI_FORMATA_IZAZOVA, NAZIVI_LEVELA_IZAZOVA } from 'zajednicko';

  let {
    dnevni,
    jeGost = false,
    kompaktno = false,
    onIgraj,
  }: {
    dnevni: IzazovDanaDto;
    jeGost?: boolean;
    kompaktno?: boolean;
    onIgraj?: () => void;
  } = $props();

  const naslovIzazova = $derived(
    `${NAZIVI_LEVELA_IZAZOVA[dnevni.level]} · ${NAZIVI_FORMATA_IZAZOVA[dnevni.format]} · ${dnevni.naziv}`,
  );
</script>

<section
  class="kartica-izazov-dana"
  class:kompaktno
  data-testid="izazov-dana-kartica"
  aria-labelledby="izazov-dana-naslov"
>
  <div class="glava">
    <h2 id="izazov-dana-naslov">Izazov dana</h2>
    {#if dnevni.dovrsenDanas}
      <p class="status dovrsen" data-testid="izazov-dana-status">Danas dovršeno</p>
    {:else}
      <p class="status" data-testid="izazov-dana-status">Danas nije dovršen</p>
    {/if}
  </div>
  <p class="naziv" data-testid="izazov-dana-naziv">{naslovIzazova}</p>
  <p class="opis">{dnevni.opisCilja}</p>
  {#if !jeGost}
    <p class="xp" data-testid="izazov-dana-xp">+{dnevni.xpBonusa} XP</p>
  {:else}
    <p class="gost-napomena" data-testid="izazov-dana-gost-napomena">
      Registrirani račun čuva XP i dostignuća.
    </p>
  {/if}
  {#if onIgraj && !dnevni.dovrsenDanas}
    <button type="button" class="igraj" data-testid="izazov-dana-igraj" onclick={onIgraj}>
      Igraj
    </button>
  {:else if !onIgraj}
    <a class="igraj" data-testid="izazov-dana-igraj" href="/izazovi?dnevni=1">Igraj</a>
  {/if}
</section>

<style>
  .kartica-izazov-dana {
    display: grid;
    gap: 6px;
    padding: 14px 16px;
    border: 1px solid var(--boja-obrub);
    border-radius: 12px;
    background: var(--boja-povrsina-2);
  }
  .glava {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    align-items: baseline;
  }
  h2 {
    margin: 0;
    font-size: 1.05rem;
  }
  .status,
  .opis,
  .gost-napomena,
  .xp,
  .naziv {
    margin: 0;
  }
  .status {
    color: var(--boja-tekst-sekundarni);
    font-size: 0.9rem;
  }
  .status.dovrsen {
    color: var(--boja-uspjeh, #2f7d4a);
  }
  .opis,
  .gost-napomena {
    color: var(--boja-tekst-sekundarni);
    font-size: 0.92rem;
  }
  .xp {
    font-weight: 700;
  }
  .igraj {
    justify-self: start;
    margin-top: 4px;
    padding: 8px 14px;
    border: 0;
    border-radius: 8px;
    background: var(--boja-pozadina-primarna);
    color: var(--boja-tekst-na-primarnoj, #fff);
    text-decoration: none;
    font: inherit;
    cursor: pointer;
  }
  .kompaktno {
    margin: 12px 0 4px;
  }
</style>
