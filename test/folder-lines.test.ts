// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The rules a payroll application fills for the wage types of a folder (frais 2026.2,
 * avantages-en-nature 2026.2, net 2026.2): the BOSS's limits of the flat-rate allowances at
 * 1 January 2026 (chapter 10: 7,50 € on the work site, 10,40 € outside the premises, telework
 * 11,00 € a month for one day a week or 2,70 € a day within 60,20 €), the Urssaf's threshold of
 * the gifts and vouchers (5 % of the monthly ceiling, 200 € in 2026), and the inputs left at zero.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });
// The gifts are under the benefits in kind, which the application turns on when it fills them.
engine.setSituation({ "paie . date": "01/12/2026", "paie . contrat . salaire de base": "3000 €/mois", "paie . avantages en nature": "oui" });
const value = (name: string) => engine.evaluate(name).nodeValue;

describe("rules of a folder's wage types", () => {
  it("has the BOSS's limits of 1 January 2026", () => {
    assert.equal(value("paie . frais . allocations forfaitaires . restauration sur le lieu de travail"), 7.5);
    assert.equal(value("paie . frais . allocations forfaitaires . restauration hors des locaux"), 10.4);
    assert.equal(value("paie . frais . allocations forfaitaires . télétravail par jour"), 2.7);
    assert.equal(value("paie . frais . allocations forfaitaires . télétravail par jour . plafond"), 60.2);
    assert.equal(value("paie . frais . allocations forfaitaires . télétravail par semaine"), 11);
  });

  it("has the gifts' threshold of 2026: 5 % of 4 005 €, 200 € as the Urssaf rounds it", () => {
    assert.equal(value("paie . avantages en nature . cadeaux et bons d'achat . seuil"), 200);
  });

  it("leaves the inputs at zero", () => {
    for (const name of [
      "paie . frais . allocations forfaitaires . exonérée",
      "paie . frais . sur justificatifs",
      "paie . avantages en nature . cadeaux et bons d'achat . exonérés",
      "paie . net . retenues",
    ]) {
      assert.equal(value(name), 0, name);
    }
  });
});
