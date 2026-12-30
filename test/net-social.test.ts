// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The net social amount of the pays made from 1 January 2027 (net 2026.4, décret n° 2026-1129 du
 * 2 décembre 2026): the employer's share of the health and provident insurance, below the exemption
 * limits too, and the versement santé are part of it (BOSS, Montant net social, questions 13, 14
 * and 29); it follows the day of payment (question 35).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });
const PAYMENT = "paie . net . social . date de versement";
const HEALTH = {
  "paie . cotisations . santé . complémentaire santé . montant": "100 €/mois",
  "paie . cotisations . santé . complémentaire santé . taux employeur": "60%",
};
const value = (rule: string, date: string, situation: Record<string, string> = {}) => {
  engine.setSituation({ "paie . date": date, "paie . contrat . salaire de base": "3000 €/mois", ...HEALTH, ...situation });
  return Number(engine.evaluate(rule).nodeValue ?? 0);
};
const cents = (amount: number) => Math.round(amount * 100) / 100;
/** What sets the net social amount apart from the net before tax, for an employee paid in cash only. */
const above = (date: string, situation?: Record<string, string>) =>
  cents(value("paie . net . social", date, situation) - value("paie . net . avant impôt", date, situation));

describe("net social amount", () => {
  it("counts the employer's share of the health insurance from 1 January 2027", () => {
    assert.equal(above("01/12/2026"), 0);
    assert.equal(above("01/01/2027"), 60);
  });

  it("counts the executives' provident insurance, below the exemption limit too", () => {
    const executive = { "paie . contrat . statut cadre": "oui" };
    assert.equal(value("paie . cotisations . santé . prévoyance . part employeur . non déductible socialement", "01/01/2027", executive), 0);
    // 60 € and 1.50 % of 3 000 €.
    assert.equal(above("01/01/2027", executive), 105);
    assert.equal(above("01/12/2026", executive), 0);
  });

  it("counts the versement santé", () => {
    // Its reference amount of 2027 is not published: a December pay made in January.
    const allowance = { "paie . complémentaire santé . dispense": "oui", "paie . complémentaire santé . versement santé . droit": "oui" };
    const paid = value("paie . complémentaire santé . versement santé", "01/12/2026", allowance);
    assert.equal(paid, 63);
    assert.equal(above("01/12/2026", allowance), 0);
    assert.equal(above("01/12/2026", { ...allowance, [PAYMENT]: "05/01/2027" }), 63);
  });

  it("follows the day of payment, not the month worked", () => {
    assert.equal(above("01/12/2026", { [PAYMENT]: "31/12/2026" }), 0);
    assert.equal(above("01/12/2026", { [PAYMENT]: "01/01/2027" }), 60);
  });

  it("changes neither the net pay nor the taxable net", () => {
    for (const rule of ["paie . net . avant impôt", "paie . net . imposable", "paie . cotisations . total salarié"]) {
      assert.equal(value(rule, "01/12/2026", { [PAYMENT]: "05/01/2027" }), value(rule, "01/12/2026"), rule);
    }
  });
});
