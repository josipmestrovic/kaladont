<aside class="trening-meta" aria-label="Način igre" data-testid="trening-meta">
  <span class="stavka">
    <span class="oznaka">Način igre:</span>
    <strong>Trening</strong>
  </span>
</aside>

<style>
  .trening-meta {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100vw;
    margin: 0 0 10px;
    margin-left: calc(50% - 50vw);
    padding: 8px max(16px, calc(50vw - 50%));
    background: transparent;
    font-size: var(--tekst-mali);
    line-height: 1.35;
    overflow: visible;
    box-sizing: border-box;
    text-align: center;
  }

  .stavka {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    min-width: 0;
  }

  .oznaka {
    color: var(--boja-tekst-sekundarni);
    font-weight: 600;
  }

  .stavka strong {
    color: var(--boja-tekst-osnovni);
    font-weight: 800;
  }

  @media (max-width: 999px) {
    .trening-meta {
      position: absolute;
      inset: 0 0 auto;
      z-index: 1;
      width: 100%;
      max-width: 100%;
      height: var(--mobilna-greska-slot-visina);
      justify-content: center;
      margin: 0;
      padding: max(4px, env(safe-area-inset-top, 0px)) max(16px, calc(50vw - 50%)) 4px;
      text-align: center;
      overflow: hidden;
    }

    .stavka {
      justify-content: center;
    }
  }
</style>
