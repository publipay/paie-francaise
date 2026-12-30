// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The hourly rate of the overtime (salaire 2026.2): the pay of a full month tied to the employee's
 * own activity (Cass. soc. 23 September 2009, n° 08-40.636) over the monthly hours of the contract.
 * Expected amounts worked out by hand, for 2 500 € and 10 hours at 25 %.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const RATE_BASE = "paie . salaire . taux horaire . heures supplémentaires . assiette";
const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });

function overtimePay(situation: Record<string, string>): number {
  engine.setSituation({
    "paie . date": "01/12/2026",
    "paie . contrat . salaire de base": "2500 €/mois",
    "paie . temps de travail . heures supplémentaires": "10 heure/mois",
    ...situation,
  });
  const value = engine.evaluate({ valeur: "paie . salaire . heures supplémentaires", unité: "€/mois" }).nodeValue;
  return Math.round(Number(value) * 100) / 100;
}

describe("the rate of the overtime", () => {
  it("is the salary over 151.67 hours: 2 500 / 151.67 × 12.5", () => {
    assert.equal(overtimePay({}), 206.04);
  });

  it("counts the bonuses of the activity: 2 800 / 151.67 × 12.5", () => {
    assert.equal(overtimePay({ "paie . salaire . primes . activité . base": "300 €/mois" }), 230.77);
  });

  it("leaves out the bonuses the application excludes, a part of them or all", () => {
    const bonuses = { "paie . salaire . primes . activité . base": "300 €/mois" };
    assert.equal(overtimePay({ ...bonuses, [`${RATE_BASE} . primes exclues`]: "300 €/mois" }), 206.04);
    assert.equal(overtimePay({ ...bonuses, [`${RATE_BASE} . primes exclues`]: "200 €/mois" }), 214.29);
  });

  it("does not follow the salary of an incomplete month", () => {
    const halfMonth = { "paie . contrat . salaire de base": "1250 €/mois" };
    assert.equal(overtimePay({ ...halfMonth, [`${RATE_BASE} . salaire de base`]: "2500 €/mois" }), 206.04);
  });

  it("does not change in the month a 13th month is paid", () => {
    assert.equal(
      overtimePay({ "paie . salaire . primes . fin d'année": "oui", "paie . salaire . primes . fin d'année . montant": "2500 €/mois" }),
      206.04,
    );
  });
});
