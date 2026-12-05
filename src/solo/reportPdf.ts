/**
 * Draws a ReportModel as a PDF with jsPDF. Loaded only when the student asks for a PDF, so the
 * library never slows down the app.
 */
import type { ReportModel } from './report';

/**
 * jsPDF's built-in fonts only cover Windows-1252. Swap the few other characters the app uses for
 * plain ones, and anything else for "?", so nothing prints as garbage.
 */
const SWAPS: Record<string, string> = { '≥': '>=', '≤': '<=', '→': '->', '←': '<-', '−': '-', '✓': '', '✗': '', '×': 'x' };
const CP1252_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

export function pdfSafe(s: string): string {
  let out = '';
  for (const ch of s) {
    if (ch in SWAPS) out += SWAPS[ch];
    else if (ch.charCodeAt(0) <= 0xff || CP1252_EXTRA.has(ch)) out += ch;
    else out += '?';
  }
  return out;
}

const PAGE = { w: 612, h: 792, margin: 44 };
const INK: [number, number, number] = [20, 20, 20];
const MUTED: [number, number, number] = [100, 100, 100];
const RED: [number, number, number] = [170, 30, 30];

/** Builds the PDF and returns its bytes. */
export async function renderPdf(model: ReportModel): Promise<ArrayBuffer> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const width = PAGE.w - 2 * PAGE.margin;
  let y = PAGE.margin;

  const room = (h: number) => {
    if (y + h > PAGE.h - PAGE.margin) {
      doc.addPage();
      y = PAGE.margin;
    }
  };
  const write = (text: string, opts: { size: number; bold?: boolean; color?: [number, number, number]; x?: number; w?: number; gap?: number }) => {
    const x = opts.x ?? PAGE.margin;
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
    doc.setFontSize(opts.size);
    doc.setTextColor(...(opts.color ?? INK));
    const lines: string[] = doc.splitTextToSize(pdfSafe(text), opts.w ?? width - (x - PAGE.margin));
    const lh = opts.size * 1.3;
    for (const line of lines) {
      room(lh);
      doc.text(line, x, y + opts.size);
      y += lh;
    }
    y += opts.gap ?? 0;
  };

  write('PAR2Monitor solo practice debrief', { size: 9, color: MUTED });
  write(model.title, { size: 16, bold: true, gap: 2 });
  write(model.meta.join('   ·   '), { size: 9, color: MUTED, gap: 4 });
  write('Training use only. Hit and missed only, no scores.', { size: 8, color: MUTED, gap: 8 });

  for (const s of model.sections) {
    room(40);
    doc.setDrawColor(200, 200, 200);
    doc.line(PAGE.margin, y, PAGE.margin + width, y);
    y += 6;
    write(s.title, { size: 11.5, bold: true, color: s.title === 'Critical' ? RED : INK, gap: 2 });
    for (const l of s.lines) {
      const indent = l.mark ? 58 : 0;
      if (l.mark) {
        room(12);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...(l.bad ? RED : MUTED));
        doc.text(pdfSafe(l.mark), PAGE.margin + 4, y + 9);
      }
      write(l.text + (l.note ? ` (${l.note})` : ''), { size: 9.5, x: PAGE.margin + 4 + indent, color: l.bad && !l.mark ? RED : INK, gap: 1.5 });
    }
    if (s.table) {
      for (const [time, text] of s.table) {
        room(11);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...MUTED);
        doc.text(pdfSafe(time), PAGE.margin + 4, y + 8);
        write(text, { size: 8, x: PAGE.margin + 44 });
      }
    }
    y += 6;
  }

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(pdfSafe(`${model.title} · page ${i} of ${pages}`), PAGE.margin, PAGE.h - 22);
  }
  return doc.output('arraybuffer');
}
