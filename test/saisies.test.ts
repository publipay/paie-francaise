/**
 * The seizable part of a month's pay (net 2026.3): the annual scale of C. trav. R3252-2 at
 * 1 January 2026, its thresholds raised by 1 740 € for each dependant (R3252-3), and the RSA of one
 * person left in any case (R3252-5). The first two amounts are service-public's examples (F115).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });
const seizable = (income: number, dependants = 0, date = "01/12/2026") => {
  engine.setSituation({ "paie . date": date, "paie . net . saisies . revenu": `${income} €/mois`, "paie . net . saisies . personnes à charge": dependants });
  return engine.evaluate("paie . net . saisies . part saisissable").nodeValue;
};

describe("seizable part of the pay", () => {
  it("reproduces service-public's examples", () => {
    assert.equal(seizable(1500), 234.76);
    assert.equal(seizable(2500), 921.43);
  });

  it("raises every threshold by 145 € a month for each dependant", () => {
    // 663.33/20 + 354.17/10 + 355.83/5 + 352.50/4 + 353.33/3 + 361.67 x 2/3 + 39.17
    assert.equal(seizable(2480, 2), 625.93);
    assert.ok(Number(seizable(2480, 1)) > 625.93);
  });

  it("leaves the RSA of one person", () => {
    assert.equal(seizable(600), 0);
    // 1/20 of 373.33 and 1/10 of 286.67 is 47.33: only 8.31 is above 651.69.
    assert.equal(seizable(660), 8.31);
    assert.equal(seizable(660, 0, "01/03/2026"), 13.48);
    assert.equal(seizable(0), 0);
  });
});
