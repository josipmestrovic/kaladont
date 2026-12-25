import { describe, expect, it } from 'vitest';
import { greskaTutorialaIzKoda, korakZaAnalitiku } from './tutorial-analitika.js';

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
});
