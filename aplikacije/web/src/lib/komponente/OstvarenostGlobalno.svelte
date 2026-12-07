<script lang="ts">
  import { tekstOstvarenostiIgraca } from 'zajednicko';

  let { postotak }: { postotak: number | null | undefined } = $props();
  const tekst = $derived(tekstOstvarenostiIgraca(postotak));
</script>

{#if tekst}
  <p class="ostvarenost-globalno">{tekst}</p>
{/if}

<style>
  .ostvarenost-globalno {
    margin: 8px 0 0;
    color: var(--boja-zlato-tekst);
    font-size: var(--tekst-mali);
    font-style: italic;
  }
</style>
