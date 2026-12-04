<script lang="ts">
  interface Props {
    tekst?: string;
  }

  let { tekst = 'ili emailom' }: Props = $props();
</script>

<div class="razdjelnik" aria-hidden="true">
  <span>{tekst}</span>
</div>

<style>
  .razdjelnik {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
  }

  .razdjelnik::before,
  .razdjelnik::after {
    height: 1px;
    flex: 1;
    background: var(--boja-obrub);
    content: '';
  }
</style>
