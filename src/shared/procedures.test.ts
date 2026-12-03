import { describe, expect, it } from 'vitest';
import { PROCEDURES, doneProcedures, visibilityFor } from './procedures';

describe('procedure switches', () => {
  it('SpO2 probe reveals SpO2, pleth and pulse rate only', () => {
    const v = visibilityFor(['spo2']);
    expect(v).toMatchObject({ spo2: true, pleth: true, hr: true, ecg: false, nibp: false, etco2: false, rr: false });
  });

  it('EtCO2 line reveals EtCO2, capnography and RR', () => {
    expect(visibilityFor(['etco2'])).toMatchObject({ etco2: true, capno: true, rr: true, spo2: false });
  });

  it('removing the SpO2 probe keeps HR while leads are on', () => {
    expect(visibilityFor(['leads']).hr).toBe(true);
    expect(visibilityFor([]).hr).toBe(false);
  });

  it('defib pads are a procedure of their own that reveals no reading', () => {
    expect(visibilityFor(['pads'])).toMatchObject({ pads: true, ecg: false, hr: false, spo2: false });
    expect(visibilityFor(['leads']).pads).toBe(false);
  });

  it('round-trips through doneProcedures', () => {
    const all = PROCEDURES.map((p) => p.id);
    expect(doneProcedures(visibilityFor(all))).toEqual(all);
    expect(doneProcedures(visibilityFor(['cuff', 'temp']))).toEqual(['cuff', 'temp']);
  });
});
