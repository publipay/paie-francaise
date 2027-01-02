// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The rates of 1 January 2027 (décret n° 2026-1364 du 30 décembre 2026): the employer's health
 * insurance, the mutualised part of the accidents at work and the Tdelta of the general reduction,
 * and those of 2026 for the periods before. The reductions are computed by hand with the SMIC of
 * 1 January 2026, 12,02 € × 1 820 h / 12 = 1 823,03 € a month (CSS D241-7, II).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });
const DECEMBER = "31/12/2026";
const JANUARY = "01/01/2027";

function values(date: string, salary: number, staff: number, situation: Record<string, string> = {}) {
  engine.setSituation({
    "paie . date": date,
    "paie . contrat . salaire de base": `${salary} €/mois`,
    "paie . employeur . effectif": String(staff),
    "paie . employeur . établissement . taux AT": "1.5%",
    ...situation,
  });
  const value = (name: string) => engine.evaluate(`paie . cotisations . ${name}`).nodeValue as number;
  const cents = (name: string) => Math.round(value(name) * 100) / 100;
  return {
    rate: value("santé . maladie . part employeur . taux"),
    health: cents("santé . maladie . part employeur"),
    mutualised: value("accidents du travail . taux minimum"),
    tdelta: value("réductions . Tdelta"),
    coefficient: value("réductions . RGDU . coefficient"),
    reduction: cents("réductions . RGDU"),
    urssaf: cents("réductions . RGDU . imputation Urssaf"),
    pension: cents("réductions . RGDU . imputation retraite complémentaire"),
  };
}

describe("rates of 1 January 2027", () => {
  it("lower the employer's health insurance to 12.93 %", () => {
    assert.deepEqual([values(DECEMBER, 2500, 20).rate, values(DECEMBER, 2500, 20).health], [13, 325]);
    assert.deepEqual([values(JANUARY, 2500, 20).rate, values(JANUARY, 2500, 20).health], [12.93, 323.25]);
  });

  it("keep the reduced rate of the health insurance 6 points below", () => {
    const lodeom = { "paie . cotisations . réductions . lodeom . zone un": "oui" };
    assert.equal(values(DECEMBER, 2500, 20, lodeom).rate, 7);
    assert.equal(values(JANUARY, 2500, 20, lodeom).rate, 6.93);
    // 2.5 times the SMIC of 31 December 2023 is 4 368 €: the full rate above.
    assert.equal(values(JANUARY, 5000, 20, lodeom).rate, 12.93);
  });

  it("raise the mutualised part of the accidents at work to 0.53 %", () => {
    assert.equal(values(JANUARY, 2500, 20).mutualised, 0.53);
  });

  it("lower the coefficient of the general reduction", () => {
    // ½ × (3 × 1 823,0333 / 2 500 − 1) = 0,59382, to the power of 1,75 = 0,40169.
    const under50 = [values(DECEMBER, 2500, 20), values(JANUARY, 2500, 20)];
    assert.deepEqual(under50.map((v) => v.tdelta), [0.3781, 0.3778]);
    assert.deepEqual(under50.map((v) => v.coefficient), [0.1719, 0.1718]);
    assert.deepEqual(under50.map((v) => v.reduction), [429.75, 429.5]);
    const from50 = [values(DECEMBER, 2500, 60), values(JANUARY, 2500, 60)];
    assert.deepEqual(from50.map((v) => v.tdelta), [0.3821, 0.3818]);
    assert.deepEqual(from50.map((v) => v.coefficient), [0.1735, 0.1734]);
    assert.deepEqual(from50.map((v) => v.reduction), [433.75, 433.5]);
  });

  it("split the reduction on the new maximum coefficient", () => {
    // 6,01 % of pension out of 39,78 %: 429,50 × (0,3978 − 0,0601) / 0,3978.
    const january = values(JANUARY, 2500, 20);
    assert.equal(january.urssaf, 364.61);
    assert.equal(january.pension, 64.89);
  });

  it("make the maximum coefficient the sum of the eligible rates", () => {
    // Health, family allowances, old age, autonomy, accidents, housing fund, unemployment, pension.
    const sum = (health: number, accidents: number, housing: number) => health + 5.25 + 2.11 + 8.55 + 0.3 + accidents + housing + 4 + 6.01;
    const journalists = (health: number, accidents: number, housing: number) => health + 0.8 * 5.25 + 1.69 + 0.8 * 8.55 + 0.3 + accidents + housing + 4 + 6.01;
    const maximum = (date: string, staff: number, journalist = false) =>
      Math.round((0.02 + values(date, 2500, staff, { "paie . cotisations . journalistes . abattement": journalist ? "oui" : "non" }).tdelta) * 10000) / 100;
    const round = (rate: number) => Math.round(rate * 100) / 100;
    assert.equal(maximum(DECEMBER, 20), round(sum(13, 0.49, 0.1)));
    assert.equal(maximum(JANUARY, 20), round(sum(12.93, 0.53, 0.1)));
    assert.equal(maximum(JANUARY, 60), round(sum(12.93, 0.53, 0.5)));
    // 80 % of the mutualised part, rounded: 0,39 % in 2026 (the BOSS's Tdelta), 0,42 % in 2027.
    assert.equal(maximum(DECEMBER, 20, true), round(journalists(13, 0.39, 0.1)));
    assert.equal(maximum(JANUARY, 20, true), round(journalists(12.93, 0.42, 0.1)));
    assert.equal(maximum(JANUARY, 60, true), round(journalists(12.93, 0.42, 0.5)));
  });
});
