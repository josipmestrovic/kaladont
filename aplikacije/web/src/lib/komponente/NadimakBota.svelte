<script lang="ts">
  import { PRIKAZ_BOTA } from '$lib/prikaz-imena.js';

  let {
    nadimak: _nadimak,
    class: className = '',
  }: {
    /** Interni nadimak ostaje u pozivu; korisnik vidi samo BOT. */
    nadimak: string;
    class?: string;
  } = $props();
</script>

<span class="nadimak-bota {className}" title={PRIKAZ_BOTA}>{PRIKAZ_BOTA}</span>

<style>
  .nadimak-bota {
    color: var(--boja-bot-oznaka);
    font-weight: 700;
    white-space: nowrap;
  }
</style>
