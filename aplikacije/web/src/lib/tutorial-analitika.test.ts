import { describe, expect, it } from 'vitest';
import {
  brojIspalihBotova,
  greskaTutorialaIzKoda,
  ishodPomociTutoriala,
  jePrivremenoSkrivanjeStranice,
  korakZaAnalitiku,
  pomocUspjelaUProzoru,
} from './tutorial-analitika.js';

describe('tutorial analitika mapiranje', () => {
  it('prevodi interne korake u lijevak', () => {
    expect(korakZaAnalitiku('avatar')).toBe('avatar');
    expect(korakZaAnalitiku('unos')).toBe('word_input');
    expect(korakZaAnalitiku('predaja')).toBe('surrender_intro');
    expect(korakZaAnalitiku(null)).toBe('free_play');
    expect(korakZaAnalitiku('prilika')).toBe('dangerous_help');
    expect(korakZaAnalitiku('zavrsetak')).toBe('game_end');
  });

  it('mapira kodove greške', () => {
    expect(greskaTutorialaIzKoda('RIJEC_NE_POSTOJI')).toBe('not_in_dict');
    expect(greskaTutorialaIzKoda('KRIVA_SLOVA')).toBe('wrong_prefix');
    expect(greskaTutorialaIzKoda('PREKRATKA_RIJEC')).toBe('too_short');
    expect(greskaTutorialaIzKoda('RIJEC_ISKORISTENA')).toBe('repeated');
  });

  it('pagehide preskače samo persisted bfcache', () => {
    expect(jePrivremenoSkrivanjeStranice({ persisted: true })).toBe(true);
    expect(jePrivremenoSkrivanjeStranice({ persisted: false })).toBe(false);
  });

  it('pomoć broji samo novo ispadanje bota nakon prihvata', () => {
    const sjedala = [
      { igracId: 'ja', jeBot: false },
      { igracId: 'bot-1', jeBot: true },
      { igracId: 'bot-2', jeBot: true },
    ];
    expect(brojIspalihBotova([{ igracId: 'bot-1' }], sjedala)).toBe(1);
    expect(ishodPomociTutoriala({
      botoviPrije: 1,
      botoviSada: 1,
      rijecOdigrana: true,
      brojIskoristenihPrijeRijeci: 4,
      brojIskoristenihSada: 5,
      tutorialZavrsen: false,
    })).toBeNull();
    expect(ishodPomociTutoriala({
      botoviPrije: 1,
      botoviSada: 2,
      rijecOdigrana: true,
      brojIskoristenihPrijeRijeci: 4,
      brojIskoristenihSada: 5,
      tutorialZavrsen: false,
    })).toBe('da');
    expect(ishodPomociTutoriala({
      botoviPrije: 1,
      botoviSada: 1,
      rijecOdigrana: true,
      brojIskoristenihPrijeRijeci: 4,
      brojIskoristenihSada: 6,
      tutorialZavrsen: false,
    })).toBe('ne');
    expect(ishodPomociTutoriala({
      botoviPrije: 1,
      botoviSada: 2,
      rijecOdigrana: true,
      brojIskoristenihPrijeRijeci: 4,
      brojIskoristenihSada: 6,
      tutorialZavrsen: false,
    })).toBe('ne');
    expect(ishodPomociTutoriala({
      botoviPrije: 1,
      botoviSada: 2,
      rijecOdigrana: true,
      brojIskoristenihPrijeRijeci: 4,
      brojIskoristenihSada: 4,
      tutorialZavrsen: false,
    })).toBe('da');
    expect(pomocUspjelaUProzoru({
      botoviPrije: 1,
      botoviSada: 2,
      rijecOdigrana: true,
      brojIskoristenihPrijeRijeci: 4,
      brojIskoristenihSada: 5,
    })).toBe(true);
    expect(ishodPomociTutoriala({
      botoviPrije: 1,
      botoviSada: 2,
      rijecOdigrana: true,
      brojIskoristenihPrijeRijeci: 4,
      brojIskoristenihSada: 6,
      tutorialZavrsen: true,
      uspjehZapamcen: true,
    })).toBe('da');
  });
});
