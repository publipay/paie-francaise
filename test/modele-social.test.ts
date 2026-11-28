/**
 * Differential check of the migration from modele-social 11.1.0: every rule of the base layer that
 * modele-social also has gives the same value, for situations of employees (an employee's
 * modele-social situation sets `dirigeant` to `non`, the value paie-legale's cuts stand for).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine, { type Rule } from "publicodes";
import modeleSocial from "modele-social";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const quiet = { logger: { log() {}, warn() {}, error() {} } };
// The base layer only: the other layers correct and complete it on purpose (the taxable net of
// taxable-income, the provident rates, the exemptions), and are checked by payroll-core's tests.
assert.equal(RULE_LAYERS[0], "social");
const rules = await COMPILED_LAYERS.social.at(-1)!.loadRules();

/** Changed on purpose: the household's income tax scale is left out, so the default is the neutral rate. */
const CHANGED = new Set(["impôt . méthode de calcul . par défaut"]);

const SITUATIONS: Record<string, Record<string, string | number>> = {
  "a non-executive employee": { "salarié . contrat . salaire brut": "2500 €/mois", "salarié . contrat . statut cadre": "non" },
  "an executive above the ceiling": { "salarié . contrat . salaire brut": "9000 €/mois", "salarié . contrat . statut cadre": "oui" },
  "a part-time employee at the minimum wage": {
    "salarié . contrat . salaire brut": "1000 €/mois",
    "salarié . contrat . temps de travail . temps partiel": "oui",
    "salarié . contrat . temps de travail . temps partiel . heures par semaine": "20 heures/semaine",
  },
  "an apprentice": { "salarié . contrat": "'apprentissage'", "salarié . contrat . salaire brut": "1200 €/mois" },
  "a fixed-term contract in Alsace-Moselle with overtime": {
    "salarié . contrat": "'CDD'",
    "salarié . contrat . CDD . motif": "'classique . accroissement activité'",
    "salarié . contrat . salaire brut": "3000 €/mois",
    "salarié . régimes spécifiques . alsace moselle": "oui",
    "salarié . temps de travail . heures supplémentaires": "10 heures/mois",
    "entreprise . salariés . effectif": 60,
  },
};

describe("paie-legale against modele-social 11.1.0", () => {
  const ours = new Engine(rules, quiet);
  const theirs = new Engine(modeleSocial as Record<string, Rule>, quiet);
  const names = Object.keys(ours.getParsedRules()).filter((name) => name in theirs.getParsedRules() && !CHANGED.has(name));

  for (const [label, situation] of Object.entries(SITUATIONS)) {
    for (const date of ["01/01/2025", "01/10/2026"]) {
      it(`gives the same values for ${label} on ${date}`, () => {
        ours.setSituation({ date, "impôt . méthode de calcul": "'taux neutre'", ...situation } as never);
        theirs.setSituation({ date, dirigeant: "non", "impôt . méthode de calcul": "'taux neutre'", ...situation } as never);
        const differences = names.flatMap((name) => {
          const a = ours.evaluate(name).nodeValue;
          const b = theirs.evaluate(name).nodeValue;
          return JSON.stringify(a) === JSON.stringify(b) ? [] : [`${name}: ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`];
        });
        assert.deepEqual(differences, []);
      });
    }
  }
});
