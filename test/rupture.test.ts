// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The end of a contract (layer `rupture`): the legal notice of a dismissal (C. trav. L1234-1), the
 * legal indemnity of the reason (L1234-9, R1234-1, R1234-2, L1237-7, L1237-13, D1237-1) and the
 * regime of the indemnity paid (CGI 80 duodecies; CSS L242-1, L136-1-1 III 5°, L137-12), with the
 * examples of the BOSS (Indemnités de rupture) and the PASS of 2026, 48 060 €.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });

type Inputs = {
  motif: string;
  ancienneté?: number;
  salaire?: number;
  indemnité?: number;
  conventionnelle?: number;
  brutPrécédent?: number;
  pension?: boolean;
};

function evaluate(inputs: Inputs) {
  engine.setSituation({
    "paie . date": "01/10/2026",
    "paie . rupture . motif": `'${inputs.motif}'`,
    "paie . rupture . ancienneté": `${inputs.ancienneté ?? 0} mois`,
    "paie . rupture . salaire de référence": `${inputs.salaire ?? 0} €/mois`,
    ...(inputs.indemnité !== undefined && { "paie . rupture . indemnité": `${inputs.indemnité} €/mois` }),
    ...(inputs.conventionnelle !== undefined && { "paie . rupture . indemnité conventionnelle": `${inputs.conventionnelle} €/mois` }),
    ...(inputs.brutPrécédent !== undefined && {
      "paie . rupture . salaire brut de l'année précédente": `${inputs.brutPrécédent} €/mois`,
    }),
    "paie . rupture . droit à une pension": inputs.pension ? "oui" : "non",
  });
  const value = (name: string) => engine.evaluate(`paie . rupture . ${name}`).nodeValue;
  return {
    légale: value("indemnité légale"),
    préavis: value("préavis légal"),
    montant: value("indemnité"),
    nonImposable: value("indemnité . non imposable"),
    nonSoumise: value("indemnité . non soumise à cotisations"),
    exclueCSG: value("indemnité . exclue de la CSG"),
    soumise: value("indemnité . soumise à cotisations"),
    contribution: value("contribution patronale"),
  };
}

describe("legal indemnity and notice", () => {
  it("pays a quarter of a month per year up to ten years, a third beyond, from 8 months", () => {
    // 12 years and 10 months: 3 000 € × (10 / 4 + 2.8333 / 3).
    const dismissal = evaluate({ motif: "licenciement", ancienneté: 154, salaire: 3000 });
    assert.equal(dismissal.légale, 10333.33);
    assert.equal(dismissal.préavis, 2);
    assert.equal(dismissal.montant, 10333.33);
    // 7 months: no indemnity, a month of notice; under 6 months, the agreement's or the usages'.
    const short = evaluate({ motif: "licenciement économique", ancienneté: 7, salaire: 3000 });
    assert.equal(short.légale, 0);
    assert.equal(short.préavis, 1);
    assert.equal(evaluate({ motif: "licenciement", ancienneté: 5, salaire: 3000 }).préavis, null);
    // A conventional termination at any seniority: 3 000 € × 7 / 12 / 4.
    assert.equal(evaluate({ motif: "rupture conventionnelle", ancienneté: 7, salaire: 3000 }).légale, 437.5);
    assert.equal(evaluate({ motif: "licenciement", ancienneté: 18, salaire: 3000 }).préavis, 1);
  });

  it("pays a voluntary retirement by months of salary after ten, fifteen, twenty and thirty years", () => {
    const retirement = (years: number) => evaluate({ motif: "départ volontaire à la retraite", ancienneté: years * 12, salaire: 2000 }).légale;
    assert.deepEqual([9, 10, 15, 20, 30].map(retirement), [0, 1000, 2000, 3000, 4000]);
  });

  it("pays the more favourable of the legal and the agreement's indemnity by default", () => {
    assert.equal(evaluate({ motif: "licenciement", ancienneté: 154, salaire: 3000, conventionnelle: 12000 }).montant, 12000);
  });
});

describe("regime of the indemnity", () => {
  it("follows the examples of the BOSS", () => {
    // § 380: a contractual dismissal indemnity of 60 000 €, 50 000 € by the agreement, 24 000 € of pay in 2025.
    assert.deepEqual(
      evaluate({ motif: "licenciement", ancienneté: 240, indemnité: 60000, conventionnelle: 50000, brutPrécédent: 24000 }),
      {
        légale: 0,
        préavis: 2,
        montant: 60000,
        nonImposable: 50000,
        nonSoumise: 50000,
        exclueCSG: 50000,
        soumise: 10000,
        contribution: 0,
      },
    );
    // § 380: 138 000 €, 120 000 € by the agreement, 250 000 € of pay: not taxable, 2 PASS excluded.
    const high = evaluate({ motif: "licenciement", ancienneté: 240, indemnité: 138000, conventionnelle: 120000, brutPrécédent: 250000 });
    assert.deepEqual([high.nonImposable, high.nonSoumise, high.exclueCSG, high.soumise], [138000, 96120, 96120, 41880]);
    // § 960 and § 1000: a conventional termination of 19 000 €, of 150 000 € (contribution of 38 448 €).
    const conventional = (indemnité: number, brutPrécédent: number) =>
      evaluate({ motif: "rupture conventionnelle", indemnité, conventionnelle: 8000, brutPrécédent });
    const small = conventional(19000, 30000);
    assert.deepEqual([small.nonImposable, small.nonSoumise, small.exclueCSG, small.soumise, small.contribution], [19000, 19000, 8000, 0, 7600]);
    const large = conventional(150000, 150000);
    assert.equal(large.nonSoumise, 96120);
    assert.equal(large.contribution, 38448);
    // Above 10 PASS, subject in full; a voluntary retirement, always.
    assert.equal(conventional(500000, 300000).soumise, 500000);
    assert.equal(evaluate({ motif: "départ volontaire à la retraite", indemnité: 3000, conventionnelle: 3000, pension: true }).soumise, 3000);
  });

  it("taxes the conventional termination of an employee who may draw a pension", () => {
    const pension = evaluate({ motif: "rupture conventionnelle", indemnité: 19000, conventionnelle: 8000, brutPrécédent: 30000, pension: true });
    assert.equal(pension.nonImposable, 0);
    // Excluded from the contributions within the same limits, taxable or not.
    assert.equal(pension.nonSoumise, 19000);
  });
});
