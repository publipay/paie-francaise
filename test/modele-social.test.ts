// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * Differential check of the migration from modele-social 11.1.0: every rule of paie-francaise taken
 * from modele-social (docs/modele-social.csv) gives the same value as there, for situations of
 * employees (an employee's modele-social situation sets `dirigeant` to `non`, the value
 * paie-francaise's cuts stand for).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import Engine, { type Rule } from "publicodes";
import modeleSocial from "modele-social";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const quiet = { logger: { log() {}, warn() {}, error() {} } };
const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const rules = Object.assign({}, ...layers) as Record<string, Rule>;

/** modele-social's names and their paie-francaise names (docs/modele-social.csv). */
const NAMES = new Map(
  readFileSync(new URL("../docs/modele-social.csv", import.meta.url), "utf8")
    .trim().split("\n").slice(1)
    .map((line) => line.match(/^("(?:[^"]|"")*"|[^,]*),("(?:[^"]|"")*"|[^,]*)/)!.slice(1, 3)
      .map((cell) => cell.replace(/^"|"$/g, "").replaceAll('""', '"')) as [string, string])
    .filter(([, name]) => name !== ""),
);
/**
 * Changed on purpose: the household's income tax scale is left out, so the default is the neutral
 * rate; the taxable net deducts the provident contributions within the tax limit (CGI 83, 1° quater),
 * which modele-social does not.
 */
const CHANGED = new Set(["impôt . méthode de calcul . par défaut"]);
const GENERAL_REDUCTION_HOURLY_SMIC = "paie . cotisations . réductions . RGDU . SMIC . SMIC horaire";
const TAXABLE_NET = ["impôt . montant", "impôt . revenu imposable", "SMIC . net imposable", "salarié . rémunération . net . imposable",
  "salarié . rémunération . net . imposable . sans déductions", "salarié . rémunération . net . payé après impôt"];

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

describe("paie-francaise against modele-social 11.1.0", () => {
  const ours = new Engine(rules, quiet);
  const theirs = new Engine(modeleSocial as Record<string, Rule>, quiet);
  const names = [...NAMES].filter(([old]) => old in theirs.getParsedRules() && !CHANGED.has(old));

  for (const [label, situation] of Object.entries(SITUATIONS)) {
    for (const date of ["01/01/2025", "01/10/2026"]) {
      it(`gives the same values for ${label} on ${date}`, () => {
        const ourSituation = Object.fromEntries(
          Object.entries({ date, "impôt . méthode de calcul": "'taux neutre'", ...situation }).map(([k, v]) => [NAMES.get(k), v]),
        );
        // Changed on purpose: the general reduction takes the SMIC of 1 January 2026 for the whole
        // year (CSS D241-7, décret n° 2026-509), modele-social the SMIC in force; set it back to
        // the SMIC in force to compare the rest.
        ourSituation[GENERAL_REDUCTION_HOURLY_SMIC] = "paie . paramètres . SMIC . horaire";
        ours.setSituation(ourSituation as never);
        theirs.setSituation({ date, dirigeant: "non", "impôt . méthode de calcul": "'taux neutre'", ...situation } as never);
        const executive = situation["salarié . contrat . statut cadre"] === "oui";
        const differences = names.flatMap(([old, name]) => {
          if (executive && TAXABLE_NET.includes(old)) return [];
          if (ours.getParsedRules()[name] === undefined) return [];
          const norm = (v: unknown) => (v === undefined ? null : v);
          const a = norm(ours.evaluate(name).nodeValue);
          const b = norm(theirs.evaluate(old).nodeValue);
          return JSON.stringify(a) === JSON.stringify(b) ? [] : [`${name} (${old}): ${JSON.stringify(a)} instead of ${JSON.stringify(b)}`];
        });
        assert.deepEqual(differences, []);
      });
    }
  }
});
