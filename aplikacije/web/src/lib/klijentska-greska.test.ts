import { describe, expect, it } from 'vitest';
import { podaciKlijentskeGreske, tekstGreskeStranice } from './klijentska-greska.js';

describe('podaciKlijentskeGreske', () => {
  it('u Umami šalje status i putanju bez identifikatora', () => {
    expect(podaciKlijentskeGreske(500, '/partija/123e4567-e89b-12d3-a456-426614174000')).toEqual({
      status: '500',
      putanja: '/partija/:id',
    });
  });
});

describe('tekstGreskeStranice', () => {
  it('500 mijenja golem Internal Error u osvježavanje', () => {
    expect(tekstGreskeStranice(500, 'Internal Error')).toEqual({
      naslov: 'Stranica se nije učitala',
      opis: 'Osvježi stranicu da povučeš zadnju verziju.',
    });
  });

  it('poznatu 404 poruku ostavlja', () => {
    expect(tekstGreskeStranice(404, 'Objava nije pronađena.')).toEqual({
      naslov: 'Stranica nije pronađena',
      opis: 'Objava nije pronađena.',
    });
  });

  it('nepoznatu adresu ne ostavlja na engleskom Not Found', () => {
    expect(tekstGreskeStranice(404, 'Not Found')).toEqual({
      naslov: 'Stranica nije pronađena',
      opis: 'Ova adresa ne vodi na stranicu Kaladonta.',
    });
  });
});
