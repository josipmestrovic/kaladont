<script lang="ts">
  import { tekstSoftFeedbackMrtvihSlova } from '$lib/soft-feedback-mrtvih-slova.js';

  let {
    rijecUzrok = null,
    onPrijavi,
  }: {
    rijecUzrok?: string | null;
    onPrijavi: () => void;
  } = $props();

  const tekst = $derived(tekstSoftFeedbackMrtvihSlova(rijecUzrok));
</script>

<div
  class="soft-feedback-mrtvih-slova"
  role="status"
  data-testid="soft-feedback-mrtvih-slova"
>
  <p class="soft-feedback-naslov">{tekst.naslov}</p>
  <p>{tekst.utjeha}</p>
  <p>{tekst.prijava}</p>
  <button type="button" class="soft-feedback-gumb" onclick={onPrijavi}>{tekst.gumb}</button>
</div>

<style>
  .soft-feedback-mrtvih-slova {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    max-width: 36rem;
    margin: 0 auto 12px;
    text-align: center;
  }

  .soft-feedback-mrtvih-slova p {
    margin: 0;
    color: var(--boja-tekst-sekundarni);
    font-size: var(--tekst-sitni);
    line-height: 1.4;
  }

  .soft-feedback-naslov {
    color: var(--boja-tekst-osnovni);
    font-weight: 700;
  }

  .soft-feedback-gumb {
    margin-top: 4px;
    padding: 8px 14px;
    border: 1px solid var(--boja-obrub-jaci);
    border-radius: 6px;
    background: var(--boja-povrsina);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
  }
</style>
