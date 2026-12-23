<script lang="ts">
  import { PORUKE } from 'zajednicko';

  interface Props {
    tekst: string;
    cilj: HTMLElement | null;
    onRazumijem: () => void;
  }

  let { tekst, cilj, onRazumijem }: Props = $props();

  let okvir = $state({ top: 0, left: 0, width: 0, height: 0, spreman: false });

  function izmjeri() {
    if (!cilj) {
      okvir = { top: 0, left: 0, width: 0, height: 0, spreman: false };
      return;
    }
    const r = cilj.getBoundingClientRect();
    const pad = 8;
    okvir = {
      top: Math.max(8, r.top - pad),
      left: Math.max(8, r.left - pad),
      width: Math.min(window.innerWidth - 16, r.width + pad * 2),
      height: Math.min(window.innerHeight - 16, r.height + pad * 2),
      spreman: r.width > 0 && r.height > 0,
    };
  }

  $effect(() => {
    void cilj;
    izmjeri();
    const naPromjenu = () => izmjeri();
    window.addEventListener('resize', naPromjenu);
    window.addEventListener('scroll', naPromjenu, true);
    const id = window.setInterval(izmjeri, 250);
    return () => {
      window.removeEventListener('resize', naPromjenu);
      window.removeEventListener('scroll', naPromjenu, true);
      window.clearInterval(id);
    };
  });
</script>

<div class="tutorial-sloj" role="dialog" aria-modal="true" aria-labelledby="tutorial-tekst" data-testid="tutorial-spotlight">
  <div class="tutorial-zatamnjenje" aria-hidden="true"></div>
  {#if okvir.spreman}
    <div
      class="tutorial-rupa"
      style:top="{okvir.top}px"
      style:left="{okvir.left}px"
      style:width="{okvir.width}px"
      style:height="{okvir.height}px"
    ></div>
  {/if}
  <div class="tutorial-kartica">
    <p id="tutorial-tekst">{tekst}</p>
    <button type="button" class="tutorial-razumijem" data-testid="tutorial-razumijem" onclick={onRazumijem}>
      {PORUKE.tutorialRazumijem}
    </button>
  </div>
</div>

<style>
  .tutorial-sloj {
    position: fixed;
    inset: 0;
    z-index: 80;
    pointer-events: none;
  }
  .tutorial-zatamnjenje {
    position: absolute;
    inset: 0;
    background: rgb(8 10 18 / 0.72);
    pointer-events: auto;
  }
  .tutorial-rupa {
    position: absolute;
    border-radius: 16px;
    box-shadow: 0 0 0 9999px rgb(8 10 18 / 0.72);
    outline: 3px solid #f5c542;
    pointer-events: none;
    z-index: 1;
  }
  .tutorial-kartica {
    position: absolute;
    left: 50%;
    bottom: max(16px, env(safe-area-inset-bottom));
    transform: translateX(-50%);
    width: min(28rem, calc(100vw - 24px));
    background: #1b2030;
    color: #f4f1e8;
    border: 1px solid rgb(245 197 66 / 0.45);
    border-radius: 16px;
    padding: 16px;
    z-index: 2;
    pointer-events: auto;
    display: grid;
    gap: 12px;
  }
  .tutorial-kartica p {
    margin: 0;
    line-height: 1.45;
  }
  .tutorial-razumijem {
    justify-self: end;
    min-height: 44px;
    padding: 0 18px;
    border: 0;
    border-radius: 999px;
    background: #f5c542;
    color: #1b2030;
    font-weight: 700;
    cursor: pointer;
  }
</style>
