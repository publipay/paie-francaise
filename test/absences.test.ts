// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The social security's daily allowance of a day of absence (layer `absences` from 2026.2), by the
 * reason, the rank of the day and the pays of reference: the waiting days (CSS R323-1), the second
 * rate of an accident (R433-3), the pays missing (R323-8) and the taxable part (CGI 80 quinquies
 * and 81, 8°). The pays are below every ceiling, so the amounts follow from the texts alone.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });
const PREFIX = "paie . absences . indemnités journalières";

/** `pays`: the last one is the month before the stoppage. */
function evaluate({ motive, rank, pays = [1800] }: { motive: string; rank?: number; pays?: number[] }) {
  engine.setSituation({
    "paie . date": "30/09/2026",
    [`${PREFIX} . motif`]: `'${motive}'`,
    ...(rank !== undefined && { [`${PREFIX} . rang du jour`]: `${rank} jour` }),
    ...Object.fromEntries(pays.map((pay, index) => [`${PREFIX} . paie ${3 - pays.length + index + 1}`, `${pay} €/mois`])),
  });
  const value = (name: string) => engine.evaluate(`${PREFIX} . ${name}`).nodeValue;
  const estimate = value("estimation");
  return {
    estimate: typeof estimate === "number" ? Math.round(estimate * 100) / 100 : estimate,
    paid: value("jour indemnisé"),
    taxable: engine.evaluate({ valeur: `${PREFIX} . part imposable`, unité: "%" }).nodeValue,
  };
}

describe("daily allowance of a day of absence", () => {
  it("pays a sick leave from its fourth day", () => {
    // 0.5 × 5 400 / 91.25 = 29.59 €.
    assert.deepEqual(evaluate({ motive: "maladie", rank: 1 }), { estimate: 0, paid: false, taxable: 100 });
    assert.deepEqual(evaluate({ motive: "maladie", rank: 3 }), { estimate: 0, paid: false, taxable: 100 });
    assert.deepEqual(evaluate({ motive: "maladie", rank: 4 }), { estimate: 29.59, paid: true, taxable: 100 });
    // Without a rank: the first day paid.
    assert.equal(evaluate({ motive: "maladie" }).estimate, 29.59);
  });

  it("pays the other reasons from their first day", () => {
    // 0.79 × 5 400 / 91.25 = 46.75 €; × 0.7 = 32.73 €; 0.6 × 1 800 / 30.42 = 35.50 €.
    assert.deepEqual(evaluate({ motive: "maternité", rank: 1 }), { estimate: 46.75, paid: true, taxable: 100 });
    assert.deepEqual(evaluate({ motive: "congé de naissance", rank: 1 }), { estimate: 32.73, paid: true, taxable: 100 });
    assert.deepEqual(evaluate({ motive: "accident", rank: 1 }), { estimate: 35.5, paid: true, taxable: 50 });
  });

  it("raises an accident's rate from its 29th day", () => {
    assert.equal(evaluate({ motive: "accident", rank: 28 }).estimate, 35.5);
    // 80 %, within the net daily gain: 0.79 × 1 800 / 30.42 = 46.75 €.
    assert.equal(evaluate({ motive: "accident", rank: 29 }).estimate, 46.75);
  });

  it("stops taxing a sick leave's allowance after its 60th day", () => {
    assert.equal(evaluate({ motive: "maladie", rank: 60 }).taxable, 100);
    assert.equal(evaluate({ motive: "maladie", rank: 61 }).taxable, 0);
    assert.equal(evaluate({ motive: "accident", rank: 61 }).taxable, 50);
    assert.equal(evaluate({ motive: "maternité", rank: 61 }).taxable, 100);
  });

  it("takes the average of the pays given for the months missing", () => {
    // 1 500 and 2 000: the third one at 1 750. 0.5 × 5 250 / 91.25 = 28.77 €.
    assert.equal(evaluate({ motive: "maladie", pays: [1500, 2000] }).estimate, 28.77);
    // 0.5 × (1 200 + 1 500 + 2 000) / 91.25 = 25.75 €.
    assert.equal(evaluate({ motive: "maladie", pays: [1200, 1500, 2000] }).estimate, 25.75);
  });

  it("does not estimate the therapeutic part-time, paid from its first day and taxable", () => {
    const { estimate, paid, taxable } = evaluate({ motive: "temps partiel thérapeutique", rank: 1 });
    assert.equal(estimate, null);
    assert.equal(paid, true);
    assert.equal(taxable, 100);
  });
});
