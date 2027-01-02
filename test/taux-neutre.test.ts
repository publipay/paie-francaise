// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The neutral rate of the withholding tax (CGI, article 204 H, III, 1): the three grids of the
 * finance law for 2027 (loi n° 2026-1330 du 30 décembre 2026, article 2), for the income paid from
 * 1 March 2027, and those of 2026 (loi n° 2026-103 du 19 février 2026), paid from 1 May 2026 (BOFiP
 * BOI-BAREME-000037). The day of payment chooses the grid. The limits are copied from the texts.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "../src/index.ts";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1)!.loadRules()));
const engine = new Engine(Object.assign({}, ...layers), { logger: { log() {}, warn() {}, error() {} } });

const RATES = [0, 0.5, 1.3, 2.1, 2.9, 3.5, 4.1, 5.3, 7.5, 9.9, 11.9, 13.8, 15.8, 17.9, 20, 24, 28, 33, 38, 43];
const PLACES = {
  mainland: "Paris",
  "Guadeloupe, La Réunion and Martinique": "La Réunion",
  Guyane: "Guyane",
  Mayotte: "Mayotte",
};
type Place = keyof typeof PLACES;
const GUYANE_MAYOTTE_2027 = [2052, 2218, 2473, 2788, 2895, 2994, 3093, 3436, 4741, 6137, 6921, 8031, 8834, 9788, 11360, 15282, 19438, 31153, 65757];
const GRIDS_2027: Record<Place, number[]> = {
  mainland: [1671, 1735, 1847, 1970, 2105, 2218, 2366, 2798, 3204, 3650, 4107, 4793, 5748, 7192, 8982, 12468, 16887, 26508, 56780],
  "Guadeloupe, La Réunion and Martinique": [1916, 2033, 2239, 2445, 2700, 2847, 2944, 3240, 4006, 5126, 5822, 6744, 8081, 8982, 10209, 14040, 18655, 28471, 62233],
  Guyane: GUYANE_MAYOTTE_2027,
  Mayotte: GUYANE_MAYOTTE_2027,
};

const rate = (income: number, date: string, { paidOn, place = "mainland" }: { paidOn?: string; place?: Place } = {}) => {
  engine.setSituation({
    "paie . date": date,
    ...(paidOn && { "paie . net . social . date de versement": paidOn }),
    "paie . employeur . établissement . commune . département": `'${PLACES[place]}'`,
    "paie . impôt . méthode de calcul": "'taux neutre'",
    "paie . impôt . revenu imposable": `${income} €/mois`,
  });
  return engine.evaluate("paie . impôt . taux d'imposition").nodeValue;
};

describe("neutral rate of the withholding tax", () => {
  for (const place of Object.keys(PLACES) as Place[]) {
    it(`takes the grid of 2027 from 1 March 2027: ${place}`, () => {
      const limits = GRIDS_2027[place];
      assert.equal(limits.length, RATES.length - 1);
      limits.forEach((limit, i) => {
        // « Inférieure à » the limit, then « supérieure ou égale » to it.
        assert.equal(rate(limit - 0.01, "01/03/2027", { place }), RATES[i], `under ${limit} €`);
        assert.equal(rate(limit, "01/03/2027", { place }), RATES[i + 1], `from ${limit} €`);
      });
    });
  }

  it("keeps the grid of 2026 until 28 February 2027", () => {
    for (const [place, first2026, first2027] of [["mainland", 1635, 1671], ["Guadeloupe, La Réunion and Martinique", 1875, 1916], ["Guyane", 2008, 2052], ["Mayotte", 2008, 2052]] as const) {
      assert.equal(rate(first2026, "28/02/2027", { place }), 0.5, place);
      assert.equal(rate(first2026, "01/03/2027", { place }), 0, place);
      assert.equal(rate(first2027, "01/03/2027", { place }), 0.5, place);
    }
  });

  it("follows the day of payment, not the month of the pay", () => {
    assert.equal(rate(1650, "01/02/2027", { paidOn: "28/02/2027" }), 0.5);
    assert.equal(rate(1650, "01/02/2027", { paidOn: "01/03/2027" }), 0);
    assert.equal(rate(1650, "01/03/2027", { paidOn: "26/02/2027" }), 0.5);
  });

  it("takes the grid of 2026 from 1 May 2026, that of 2025 before", () => {
    for (const [place, first2025, first2026] of [["mainland", 1620, 1635], ["Guadeloupe, La Réunion and Martinique", 1858, 1875], ["Guyane", 1990, 2008]] as const) {
      assert.equal(rate(first2025, "01/01/2026", { place }), 0.5, place);
      assert.equal(rate(first2025, "30/04/2026", { place }), 0.5, place);
      assert.equal(rate(first2025, "01/05/2026", { place }), 0, place);
      assert.equal(rate(first2026, "01/05/2026", { place }), 0.5, place);
    }
  });
});
