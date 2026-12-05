<script lang="ts">
  interface Props {
    ucitavanje?: boolean;
    disabled?: boolean;
    tekst?: string;
    tekstUcitavanja?: string;
    onKlik: () => void;
  }

  let {
    ucitavanje = false,
    disabled = false,
    tekst = 'Nastavi s Googleom',
    tekstUcitavanja = 'Otvaram Google…',
    onKlik,
  }: Props = $props();
</script>

<button
  type="button"
  class="google-gumb"
  disabled={disabled || ucitavanje}
  aria-busy={ucitavanje}
  onclick={onKlik}
>
  <span class="google-oznaka" aria-hidden="true">G</span>
  <span>{ucitavanje ? tekstUcitavanja : tekst}</span>
</button>

<style>
  .google-gumb {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 12px;
    width: 100%;
    min-height: 50px;
    padding: 12px 18px;
    border: 2px solid var(--boja-obrub);
    border-radius: var(--radijus-kartica);
    background: var(--boja-povrsina-3);
    color: var(--boja-tekst-osnovni);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
    transition: opacity 120ms ease, border-color 120ms ease;
  }

  .google-gumb:hover:not(:disabled) {
    border-color: var(--boja-tekst-osnovni);
    opacity: 0.85;
  }

  .google-gumb:focus-visible {
    outline: 2px solid var(--boja-fokus);
    outline-offset: 2px;
  }

  .google-oznaka {
    display: grid;
    width: 24px;
    height: 24px;
    place-items: center;
    border-radius: 50%;
    background: #fff;
    color: #4285f4;
    font-family: Arial, sans-serif;
    font-size: 18px;
    font-weight: 700;
  }
</style>
