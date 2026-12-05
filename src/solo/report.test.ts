import { describe, expect, it } from 'vitest';
import { buildDebrief } from '../cases/debrief';
import { fictionalWheeze } from '../cases/fixtures/fictionalWheeze';
import { buildCsv, buildReport, buildText, CSV_COLUMNS, reportFileName, type ReportInput } from './report';
import { pdfSafe, renderPdf } from './reportPdf';

const input = (run: 'model' | 'mistakes', student = 'Sam Lee'): ReportInput => {
  const { events, variation = null } = fictionalWheeze.selfTest[run];
  return {
    file: fictionalWheeze,
    variation,
    hints: false,
    events,
    debrief: buildDebrief(fictionalWheeze, events, variation),
    student,
    date: new Date(2026, 11, 5, 14, 7),
    appVersion: 'v1.27',
  };
};

/** Splits CSV text into rows of cells (handles quotes). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\r') continue;
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  return rows;
}

describe('debrief report', () => {
  it('leaves out the dispatch and the debrief questions', () => {
    const m = buildReport(input('mistakes'));
    const all = JSON.stringify(m) + buildCsv(input('mistakes'));
    expect(all).not.toContain(fictionalWheeze.dispatch);
    for (const p of fictionalWheeze.teachingPoints) expect(all).not.toContain(p);
  });

  it('lists critical, missed, hit, Directive checks and the timeline, with no scores', () => {
    const m = buildReport(input('mistakes'));
    const titles = m.sections.map((s) => s.title);
    expect(titles[0]).toBe('Critical');
    expect(titles.some((t) => /^Missed \(\d+\)$/.test(t))).toBe(true);
    expect(titles).toContain('Directive checks');
    expect(titles.at(-1)).toBe('Timeline');
    expect(m.meta).toEqual(['Student: Sam Lee', 'Date: 2026-12-05 14:07', 'Mode: Practice', 'Hints: off', 'PAR2Monitor v1.27']);
    // the only percentages are directive conditions (SpO2 < 90%), never a result
    expect(JSON.stringify(m)).not.toMatch(/score|\d+ of \d+|\d+% (hit|correct)/i);
  });

  it('says so when nothing was missed', () => {
    const m = buildReport(input('model', ''));
    expect(m.sections.find((s) => s.title === 'Missed (0)')?.lines).toEqual([{ text: 'Nothing missed.' }]);
    expect(m.meta[0]).toBe('Student: (not given)');
  });

  it('writes a CSV with one row per target, Directive check part and event', () => {
    const r = input('mistakes', 'Lee, "Sam"');
    const rows = parseCsv(buildCsv(r));
    expect(rows[0]).toEqual([...CSV_COLUMNS]);
    const body = rows.slice(1);
    expect(body.every((row) => row.length === CSV_COLUMNS.length)).toBe(true);
    expect(body.every((row) => row[0] === 'Lee, "Sam"' && row[2] === `${fictionalWheeze.id} ${fictionalWheeze.title}`)).toBe(true);
    const targets = body.filter((row) => row[6] === 'target');
    expect(targets.length).toBe(r.debrief.targets.length);
    expect(targets.map((row) => row[9])).toContain('hit');
    expect(targets.some((row) => row[9].startsWith('missed'))).toBe(true);
    expect(body.filter((row) => row[6] === 'timeline').length).toBe(r.events.length);
  });

  it("doesn't let a cell start a spreadsheet formula", () => {
    const rows = parseCsv(buildCsv(input('model', '=HYPERLINK("x")')));
    expect(rows[1][0]).toBe(`'=HYPERLINK("x")`);
  });

  it('names files by case and date', () => {
    expect(reportFileName(input('model'))).toBe(`par2monitor-${fictionalWheeze.id}-2026-12-05`);
  });

  it('keeps PDF text to characters the built-in font has', () => {
    expect(pdfSafe('RR ≥ 28 → met · café “ok” ✓')).toBe('RR >= 28 -> met · café “ok” ');
    expect(pdfSafe('日本')).toBe('??');
  });

  it('makes a PDF', async () => {
    const bytes = new Uint8Array(await renderPdf(buildReport(input('mistakes'))));
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(2000);
  });
});

describe('Copy timeline text', () => {
  it('has the summary and every timeline line, without the name, dispatch or questions', () => {
    const r = input('mistakes');
    const text = buildText(r);
    expect(text.split('\n')[0]).toBe(`PAR2Monitor debrief · ${fictionalWheeze.id} · ${fictionalWheeze.title}`);
    expect(text).toMatch(/^MISSED \(\d+\)$/m);
    expect(text).toMatch(/^HIT \(\d+\)$/m);
    expect(text).toContain('TIMELINE');
    expect(text.split('TIMELINE\n')[1].split('\n')).toHaveLength(buildReport(r).sections.at(-1)!.table!.length);
    expect(text).not.toContain('Sam Lee');
    expect(text).not.toContain(fictionalWheeze.dispatch);
    for (const q of fictionalWheeze.teachingPoints) expect(text).not.toContain(q);
  });
});
