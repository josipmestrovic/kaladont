import {
  izracunajJavniRangIzBrojaca,
  type BrojaciJavnihPobjeda,
} from 'zajednicko';

export function brojaciIzPolja(ulaz: {
  odigrane1v1?: number | null;
  pobjede1v1?: number | null;
  odigrane3p?: number | null;
  pobjede3p?: number | null;
  odigrane?: number | null;
  pobjede?: number | null;
}): BrojaciJavnihPobjeda {
  return {
    n2: ulaz.odigrane1v1 ?? 0,
    w2: ulaz.pobjede1v1 ?? 0,
    n3: ulaz.odigrane3p ?? 0,
    w3: ulaz.pobjede3p ?? 0,
    n4: ulaz.odigrane ?? 0,
    w4: ulaz.pobjede ?? 0,
  };
}

export function javniRangIzPolja(ulaz: Parameters<typeof brojaciIzPolja>[0]) {
  return izracunajJavniRangIzBrojaca(brojaciIzPolja(ulaz));
}
