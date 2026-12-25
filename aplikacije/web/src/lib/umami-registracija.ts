import { zabiljeziUmamiDogadjaj } from './umami.js';

/** Šalje se samo nakon što je poslužitelj stvarno kreirao novi račun. */
export function zabiljeziUspjesnuRegistraciju(): void {
  zabiljeziUmamiDogadjaj('registracija-uspjesna');
}
