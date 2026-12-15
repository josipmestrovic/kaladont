<script lang="ts">
  import { beforeNavigate } from '$app/navigation';
  import { umotajOtkazNavigacije } from '$lib/nova-verzija.js';

  // Prvi beforeNavigate u stablu: umota cancel() prije stranice partije i layouta.
  beforeNavigate((nav) => {
    umotajOtkazNavigacije(nav);
  });
</script>
