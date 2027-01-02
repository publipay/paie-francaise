// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The exemption limits and flat rates revalued on 1 January 2027 (Urssaf, « Frais professionnels »
 * and « Les avantages en nature »), and those of 2026 for the periods before.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });
const value = (rule: string, date: string, situation: Record<string, string> = {}) => {
  engine.setSituation({ "paie . date": date, ...situation });
  return engine.evaluate(rule).nodeValue as number;
};

describe("amounts of 1 January 2027", () => {
  const amounts: [rule: string, in2026: number, in2027: number][] = [
    ["paie . frais . titres-restaurant . déductible . plafond unitaire", 7.32, 7.57],
    ["paie . frais . allocations forfaitaires . restauration sur le lieu de travail", 7.5, 7.6],
    ["paie . frais . allocations forfaitaires . restauration hors des locaux", 10.4, 10.6],
    ["paie . frais . allocations forfaitaires . télétravail par jour", 2.7, 2.7],
    ["paie . frais . allocations forfaitaires . télétravail par jour . plafond", 60.2, 59.4],
    ["paie . frais . allocations forfaitaires . télétravail par semaine", 11, 11.2],
    ["paie . avantages en nature . nourriture . montant . repas forfaitaire", 5.5, 5.6],
    ["paie . paramètres . avantages en nature . repas", 5.5, 5.6],
    ["paie . paramètres . avantages en nature . véhicule . dépenses réelles . plafond abattement électrique", 2026.3, 2060.7],
    ["paie . paramètres . avantages en nature . véhicule . avant février 2025 . plafond abattement électrique", 2026.3, 2060.7],
    ["paie . paramètres . avantages en nature . véhicule . depuis février 2025 . plafond abattement électrique", 4641.6, 4720.5],
  ];
  for (const [rule, in2026, in2027] of amounts) {
    it(rule, () => {
      const situation = { "paie . frais . titres-restaurant": "oui", "paie . avantages en nature": "oui", "paie . avantages en nature . nourriture": "oui" };
      assert.equal(value(rule, "31/12/2026", situation), in2026);
      assert.equal(value(rule, "01/01/2027", situation), in2027);
    });
  }

  it("are those of the housing by band of pay, on the ceiling of each year", () => {
    const HOUSING = "paie . paramètres . logement forfaitaire";
    const housing = (date: string, pay: number, rooms: number) => value(HOUSING, date, { [`${HOUSING} . rémunération en espèces`]: `${pay} €/mois`, [`${HOUSING} . pièces principales`]: `${rooms} pièces` });
    // A pay of each band of 2027, for one room and for three.
    const bands: [pay: number, one: number, each: number][] = [
      [2037.49, 81.1, 43.3],
      [2037.5, 94.6, 60.7],
      [2445, 108, 81.1],
      [2852.5, 121.4, 101.2],
      [3667.5, 148.9, 128.2],
      [4482.5, 175.5, 155],
      [5297.5, 202.8, 188.9],
      [6112.5, 229.4, 215.9],
    ];
    for (const [pay, one, each] of bands) {
      assert.equal(housing("01/01/2027", pay, 1), one, `${pay}`);
      assert.equal(housing("01/01/2027", pay, 3).toFixed(2), (3 * each).toFixed(2), `${pay}`);
    }
    assert.equal(housing("31/12/2026", 2037.49, 1), 93);
    assert.equal(housing("31/12/2026", 6112.5, 3).toFixed(2), (3 * 212.3).toFixed(2));
  });
});
