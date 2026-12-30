// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The abatement of the journalists' rates (layer `cotisations`, 2026.3): 20 % of the general
 * scheme's rates on the contributions within the ceiling (arrêté du 26 mars 1987, articles 1er to
 * 3), with the rates of the Urssaf's table of 1 January 2026 (vieillesse 6,84 % and 1,69 %
 * employer, 5,52 % employee within the ceiling; family allowances 4,20 %; 80 % of the AT rate,
 * rounded; 80 % of the mobility rate), and the BOSS's Tdelta of the journalists (§ 440: 0,3453 and
 * 0,3493). The PSS of 2026 is 4 005 €.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });

function contributions(salary: number, journalist: boolean, staff = 60) {
  engine.setSituation({
    "paie . date": "01/10/2026",
    "paie . contrat . salaire de base": `${salary} €/mois`,
    "paie . employeur . effectif": String(staff),
    "paie . employeur . établissement . taux AT": "1.53%",
    "paie . employeur . établissement . commune . taux versement mobilité": "2.95%",
    "paie . cotisations . journalistes . abattement": journalist ? "oui" : "non",
  });
  const value = (name: string) => {
    const result = engine.evaluate(`paie . cotisations . ${name}`).nodeValue;
    assert.equal(typeof result, "number", name);
    return Math.round((result as number) * 100) / 100;
  };
  return {
    vieillesseEmployeurPlafonnée: value("retraite . vieillesse . part employeur . plafonnée"),
    vieillesseEmployeurDéplafonnée: value("retraite . vieillesse . part employeur . déplafonnée"),
    vieillesseSalariéPlafonnée: value("retraite . vieillesse . part salarié . plafonnée"),
    vieillesseSalariéDéplafonnée: value("retraite . vieillesse . part salarié . déplafonnée"),
    allocationsFamiliales: value("famille . allocations familiales"),
    accidentsDuTravail: value("accidents du travail"),
    versementMobilité: value("autres employeur . versement mobilité"),
    maladie: value("santé . maladie . part employeur"),
    tdelta: engine.evaluate("paie . cotisations . réductions . Tdelta").nodeValue,
  };
}

describe("abatement of the journalists' rates", () => {
  it("leaves the rates whole without the abatement", () => {
    const full = contributions(2000, false);
    assert.equal(full.vieillesseEmployeurPlafonnée, 171);
    assert.equal(full.allocationsFamiliales, 105);
    assert.equal(full.accidentsDuTravail, 30.6);
    assert.equal(full.tdelta, 0.3821);
  });

  it("abates by 20 % the rates of the Urssaf's list below the ceiling", () => {
    const abated = contributions(2000, true);
    assert.equal(abated.vieillesseEmployeurPlafonnée, 136.8); // 6,84 %
    assert.equal(abated.vieillesseEmployeurDéplafonnée, 33.76); // 1,69 % (1,688 %)
    assert.equal(abated.vieillesseSalariéPlafonnée, 110.4); // 5,52 %
    assert.equal(abated.allocationsFamiliales, 84); // 4,20 %
    assert.equal(abated.accidentsDuTravail, 24.4); // 1,53 % × 80 % = 1,224 %, rounded to 1,22 %
    assert.equal(abated.versementMobilité, 47.2); // 2,95 % × 80 %
  });

  it("does not abate the health insurance nor the employee's uncapped old-age insurance", () => {
    const abated = contributions(2000, true);
    assert.equal(abated.maladie, 260);
    assert.equal(abated.vieillesseSalariéDéplafonnée, 8);
  });

  it("keeps the full rate of an uncapped contribution above the ceiling", () => {
    const abated = contributions(5000, true);
    // (5 000 − 20 % × 4 005) × 5,25 %; the AT: 5 000 × 1,53 % − 4 005 × (1,53 % − 1,22 %).
    assert.equal(abated.allocationsFamiliales, 220.45);
    assert.equal(abated.vieillesseEmployeurDéplafonnée, 88.6);
    assert.equal(abated.accidentsDuTravail, 64.08);
    assert.equal(abated.vieillesseEmployeurPlafonnée, 273.94); // 4 005 × 6,84 %
  });

  it("gives the general reduction the journalists' Tdelta", () => {
    assert.equal(contributions(2000, true, 20).tdelta, 0.3453);
    assert.equal(contributions(2000, true, 60).tdelta, 0.3493);
  });
});
