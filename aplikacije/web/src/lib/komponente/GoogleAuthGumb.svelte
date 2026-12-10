<script lang="ts">
  interface Props {
    ucitavanje?: boolean;
    disabled?: boolean;
    samoIkona?: boolean;
    tekst?: string;
    tekstUcitavanja?: string;
    onKlik: () => void;
  }

  let {
    ucitavanje = false,
    disabled = false,
    samoIkona = false,
    tekst = 'Nastavi s Googleom',
    tekstUcitavanja = 'Otvaram Google…',
    onKlik,
  }: Props = $props();

  const pristupacnoIme = $derived(ucitavanje ? tekstUcitavanja : tekst);
</script>

<button
  type="button"
  class={['google-gumb', { 'samo-ikona': samoIkona }]}
  disabled={disabled || ucitavanje}
  aria-busy={ucitavanje}
  aria-label={samoIkona ? pristupacnoIme : undefined}
  onclick={onKlik}
>
  <svg class="google-logo" aria-hidden="true" viewBox="0 0 18 18" width="18" height="18">
    <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z" />
    <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z" />
    <path fill="#FBBC05" d="M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.347 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z" />
    <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" />
  </svg>
  {#if !samoIkona}
    <span>{pristupacnoIme}</span>
  {/if}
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

  .google-gumb.samo-ikona {
    width: 44px;
    min-width: 44px;
    height: 44px;
    min-height: 44px;
    padding: 0;
  }

  .google-gumb:hover:not(:disabled) {
    border-color: var(--boja-tekst-osnovni);
    opacity: 0.85;
  }

  .google-gumb:focus-visible {
    outline: 3px solid var(--boja-fokus);
    outline-offset: 3px;
  }

  .google-logo {
    display: block;
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
  }
</style>
