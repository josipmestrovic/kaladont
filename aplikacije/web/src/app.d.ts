/// <reference types="@sveltejs/kit" />

declare global {
  namespace App {
    /** Shallow state za Back zaštitu na /partija/[id]. */
    interface PageState {
      kaladontZastita?: 'igra' | 'fokus' | 'rezultati';
      /** Detalj Zbirke otvoren je s kartica, pa Back vraća na njih. */
      zbirkaIzKartica?: boolean;
    }
  }
}

export {};
