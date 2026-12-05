/** Plain words for a matched step, for "Did you mean" buttons and the debrief. */
import { ACTIONS, ASSESSMENTS, QUESTIONS, isKey } from '../../cases/catalog';
import { ITEMS } from '../../cases/directives';

export function intentLabel(key: string): string {
  const [kind, id] = key.split(':') as [string, string];
  if (kind === 'ask' && isKey(QUESTIONS, id)) return `Ask: ${QUESTIONS[id]}`;
  if (kind === 'assess' && isKey(ASSESSMENTS, id)) return `Check: ${ASSESSMENTS[id]}`;
  if (kind === 'do' && isKey(ACTIONS, id)) return ACTIONS[id];
  if (kind === 'give' && isKey(ITEMS, id)) return id === 'cpap' ? 'Apply CPAP' : id === 'sga' ? 'Insert a supraglottic airway' : `Give ${ITEMS[id].label}`;
  return key;
}
