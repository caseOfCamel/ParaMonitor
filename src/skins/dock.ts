/** Room the learner controls need: a slim column at the side, or a single row on top. */
const DOCK_SIDE = 104;
const DOCK_TOP = 46;

type Dock = 'side' | 'top';

/**
 * Put the learner controls wherever they cost the device the least size.
 * The device has a fixed shape, so one direction always has spare room; the controls go there.
 */
export function pickDock(winW: number, winH: number, devW: number, devH: number): Dock {
  const side = Math.min((winW - DOCK_SIDE) / devW, winH / devH);
  const top = Math.min(winW / devW, (winH - DOCK_TOP) / devH);
  return side > top ? 'side' : 'top';
}
