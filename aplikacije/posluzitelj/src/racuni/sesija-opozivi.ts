export type DogadjajOpozivaSesije =
  | { vrsta: 'sesija'; sesijaId: string }
  | { vrsta: 'igrac'; igracId: string };

type SlusateljOpozivaSesije = (dogadjaj: DogadjajOpozivaSesije) => void;

const slusatelji = new Set<SlusateljOpozivaSesije>();

export function pretplatiSeNaOpozivSesije(slusatelj: SlusateljOpozivaSesije): () => void {
  slusatelji.add(slusatelj);
  return () => slusatelji.delete(slusatelj);
}

function objaviOpoziv(dogadjaj: DogadjajOpozivaSesije): void {
  for (const slusatelj of slusatelji) {
    try {
      slusatelj(dogadjaj);
    } catch (greska) {
      console.error('Slusatelj opoziva sesije nije uspio obraditi dogadaj.', greska);
    }
  }
}

export function objaviOpozivSesije(sesijaId: string): void {
  objaviOpoziv({ vrsta: 'sesija', sesijaId });
}

export function objaviOpozivSesijaIgraca(igracId: string): void {
  objaviOpoziv({ vrsta: 'igrac', igracId });
}
