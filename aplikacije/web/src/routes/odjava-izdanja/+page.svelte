<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { api } from '$lib/api.js';

  const token = $derived($page.url.searchParams.get('token') ?? '');
  let poruka = $state('Odjavljujem obavijesti o izdanjima…');
  let uspjeh = $state(false);

  onMount(async () => {
    if (!token) {
      poruka = 'Poveznica za odjavu nije ispravna.';
      return;
    }
    try {
      await api('/racuni/odjava-izdanja', {
        method: 'POST',
        body: JSON.stringify({ token }),
      });
      uspjeh = true;
      poruka = 'Više nećeš dobivati email o novim izdanjima. Potvrde računa i reset lozinke i dalje stižu.';
    } catch (greska) {
      poruka = greska instanceof Error ? greska.message : 'Odjava nije uspjela.';
    }
  });
</script>

<svelte:head>
  <title>Odjava od izdanja | Kaladont</title>
</svelte:head>

<main>
  <h1>Obavijesti o izdanjima</h1>
  <p role={uspjeh ? 'status' : 'alert'}>{poruka}</p>
  <p><a href="/">Natrag na naslovnicu</a></p>
</main>
