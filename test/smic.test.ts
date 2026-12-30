// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The SMIC by territory and date: décret n° 2026-1082 du 25 novembre 2026 (1 December 2026) and
 * décret n° 2026-1196 du 17 décembre 2026 (Mayotte, 1 January 2027), whose notice gives the
 * monthly amount for 35 hours a week. In Mayotte the general reduction takes the SMIC in force
 * (CSS D241-7-1), elsewhere that of 1 January 2026 (D241-7).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });
const DEPARTMENT = "paie . employeur . établissement . commune . département";
const value = (rule: string, date: string, department?: string) => {
  engine.setSituation({ "paie . date": date, ...(department === undefined ? {} : { [DEPARTMENT]: `'${department}'` }) });
  return engine.evaluate(rule).nodeValue as number;
};
const HOURLY = "paie . paramètres . SMIC . horaire";

describe("SMIC", () => {
  it("is 10,03 € an hour in Mayotte from 1 January 2027, 1 521,22 € a month", () => {
    assert.equal(value(HOURLY, "01/11/2026", "Mayotte"), 9.56);
    assert.equal(value(HOURLY, "31/12/2026", "Mayotte"), 9.71);
    assert.equal(value(HOURLY, "01/01/2027", "Mayotte"), 10.03);
    assert.equal(value("paie . paramètres . SMIC", "01/01/2027", "Mayotte").toFixed(2), "1521.22");
  });

  it("stays 12,51 € an hour in the other territories, and the minimum garanti 4,39 €", () => {
    for (const department of [undefined, "La Réunion", "Guadeloupe"]) {
      assert.equal(value(HOURLY, "01/12/2026", department), 12.51);
      assert.equal(value(HOURLY, "01/01/2027", department), 12.51);
    }
    const guaranteed = "paie . paramètres . avantages en nature . minimum garanti";
    assert.equal(value(guaranteed, "01/01/2027"), 4.39);
    assert.equal(value(guaranteed, "01/01/2027", "Mayotte"), 4.39);
  });

  it("is, for the general reduction, that in force in Mayotte and that of 1 January 2026 elsewhere", () => {
    const reduction = "paie . cotisations . réductions . RGDU . SMIC . SMIC horaire";
    assert.equal(value(reduction, "01/01/2027", "Mayotte"), 10.03);
    assert.equal(value(reduction, "01/01/2027"), 12.02);
  });
});
