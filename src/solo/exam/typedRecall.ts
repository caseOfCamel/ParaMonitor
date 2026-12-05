/**
 * For the tests: fills in the Exam mode Directive check the way a student would, by typing the
 * official wording of each answer and clicking Met / Present as the attempt says. Not used by
 * the app.
 */
import { FACTS } from '../../cases/catalog';
import { ITEMS } from '../../cases/directives';
import type { DirectiveAttempt } from '../../cases/types';
import { CONDITION_LABELS, conceptsFor, emptyRecall, indicationLabel, matchIndication, mergeChips, readConditions, readContras, recallToAttempt, WITH_VALUE } from './recall';

export function throughRecall(a: DirectiveAttempt): { attempt: DirectiveAttempt; problems: string[] } {
  const problems: string[] = [];
  const f = emptyRecall(a.item);
  const ind = matchIndication(a.item, indicationLabel(a.indication));
  if (ind.outcome === 'sure' && ind.keys[0] === a.indication) f.indications = [ind.keys[0]];
  else problems.push(`indication "${indicationLabel(a.indication)}" read as ${ind.outcome} ${ind.keys.join('/')}`);

  for (const c of a.conditions) {
    const cond = ITEMS[a.item].conditions.find((x) => x.id === c.id)!;
    const concepts = conceptsFor(cond);
    const concept = (c.value != null ? concepts.find((k) => WITH_VALUE.has(k)) : null) ?? concepts[0];
    const text = `${CONDITION_LABELS[concept]}${c.value != null ? ` ${c.value}` : ''}`;
    const r = readConditions(text);
    const chip = r.chips.find((x) => x.concept === concept);
    if (!chip || r.chips.length !== 1) {
      problems.push(`condition "${text}" read as ${JSON.stringify(r)}`);
      continue;
    }
    f.conditions = mergeChips(f.conditions, [{ ...chip, met: c.met }]);
  }

  for (const k of a.contraindications) {
    const r = readContras(FACTS[k.fact]);
    const chip = r.chips.find((x) => x.concept === k.fact);
    if (!chip || r.chips.length !== 1) {
      problems.push(`contraindication "${FACTS[k.fact]}" read as ${JSON.stringify(r)}`);
      continue;
    }
    f.contras = mergeChips(f.contras, [{ ...chip, present: k.present }]);
  }

  f.give = a.give;
  if (a.rights) {
    Object.assign(f, { patient: a.rights.patient, formulation: a.rights.formulation, route: a.rights.route });
    if (a.rights.dose) Object.assign(f, { dose: String(a.rights.dose.value), unit: a.rights.dose.unit });
  }
  return { attempt: recallToAttempt(a.item, f), problems };
}
