import { describe, expect, it } from 'vitest';
import { idEviLevela } from '../src/izazovi.js';
import {
  brojJedinstvenihZavrsenihIzazova,
  izgradiMilestoneNagradeDto,
  novoOtkljucaniIzazovi,
  pragoviMilestoneZaBroj,
  XP_MILESTONE_IZAZOVA,
} from '../src/izazovi-milestone.js';

describe('milestone izazova', () => {
  it('broji samo aktivne ID-jeve i ignorira stare IZ*', () => {
    expect(brojJedinstvenihZavrsenihIzazova(new Set(['IZ01', 'IZ-L1-DV-01']))).toBe(1);
  });

  it('pragovi 15/30/45/60 i XP', () => {
    expect(pragoviMilestoneZaBroj(14)).toEqual([]);
    expect(pragoviMilestoneZaBroj(15)).toEqual([15]);
    expect(pragoviMilestoneZaBroj(60)).toEqual([15, 30, 45, 60]);
    expect(XP_MILESTONE_IZAZOVA[15]).toBe(250);
    expect(XP_MILESTONE_IZAZOVA[60]).toBe(2500);
  });

  it('DTO označava osvojene pragove', () => {
    const dto = izgradiMilestoneNagradeDto(new Map([[15, 250]]));
    expect(dto).toHaveLength(4);
    expect(dto[0]).toMatchObject({ prag: 15, osvojeno: true, awardedXp: 250 });
    expect(dto[1]?.osvojeno).toBe(false);
  });

  it('nakon 4/4 Dvoboja otključava finale; nakon 15/15 otključava L2', () => {
    const cetiri = new Set(['IZ-L1-DV-01', 'IZ-L1-DV-02', 'IZ-L1-DV-03']);
    const nakonCetiri = new Set([...cetiri, 'IZ-L1-DV-04']);
    expect(novoOtkljucaniIzazovi(cetiri, nakonCetiri)).toEqual(['IZ-L1-DV-05']);

    const cetrnaest = new Set(idEviLevela(1).slice(0, 14));
    const petnaest = new Set(idEviLevela(1));
    const novi = novoOtkljucaniIzazovi(cetrnaest, petnaest);
    expect(novi).toContain('IZ-L2-DV-01');
    expect(novi.every((id) => id.startsWith('IZ-L2-'))).toBe(true);
  });
});
