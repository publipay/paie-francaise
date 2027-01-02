// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The annual limits of the fuel, charging and forfait mobilités durables: décrets n° 2026-974 and
 * n° 2026-1363 for the contributions, CGI art. 81, 19° ter b and the loi de finances pour 2027,
 * art. 2, III, for the income tax. Each in its year, and the permanent ones before and after.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });

/** The overall limit, the fuel's, the one with a subscription, and whether the fuel is apart and allowed with a subscription. */
const limits = (regime: "cotisations" | "impôt", date: string) => {
  engine.setSituation({ "paie . date": date });
  return ["globale", "carburant", "avec abonnement", "carburant à part", "carburant avec abonnement"].map(
    (name) => engine.evaluate(`paie . frais . transport personnel . limites . ${regime} . ${name}`).nodeValue,
  );
};

const PERMANENT = [600, 300, 900, false, false];

describe("limits of the personal transport costs", () => {
  it("of the contributions: 1 000 € for all in 2026, for the fuel alone and apart in 2027", () => {
    assert.deepEqual(limits("cotisations", "31/12/2025"), PERMANENT);
    assert.deepEqual(limits("cotisations", "01/01/2026"), [1000, 1000, 1000, false, true]);
    assert.deepEqual(limits("cotisations", "31/12/2026"), [1000, 1000, 1000, false, true]);
    assert.deepEqual(limits("cotisations", "01/01/2027"), [600, 1000, 900, true, true]);
    assert.deepEqual(limits("cotisations", "31/12/2027"), [600, 1000, 900, true, true]);
    assert.deepEqual(limits("cotisations", "01/01/2028"), PERMANENT);
  });

  it("of the income tax: 1 000 € for the fuel, apart, in 2026 and in 2027", () => {
    assert.deepEqual(limits("impôt", "31/12/2025"), PERMANENT);
    assert.deepEqual(limits("impôt", "01/01/2026"), [600, 1000, 900, true, true]);
    assert.deepEqual(limits("impôt", "31/12/2027"), [600, 1000, 900, true, true]);
    assert.deepEqual(limits("impôt", "01/01/2028"), PERMANENT);
  });
});
