// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict";
import { test } from "node:test";
import { isCited, isRelevant, textNumber, textsSince } from "../scripts/check-journal-officiel.ts";

const summary = (date: string, ...titles: [string, string][]) => ({
  titre: `JORF du ${date}`,
  datePubli: Date.parse(date),
  structure: { tms: [{ titre: "Textes généraux", liensTxt: titles.map(([id, titre]) => ({ id, titre })) }] },
});

test("keeps the texts of the issues published since the date, in summary order", () => {
  const texts = textsSince(
    [
      summary("2026-12-12", ["JORFTEXT000000000002", "B"], ["JORFTEXT000000000003", "C"]),
      summary("2026-11-30", ["JORFTEXT000000000001", "A"]),
    ],
    "2026-12-01",
  );
  assert.deepEqual(texts.map((text) => [text.date, text.title]), [["2026-12-12", "B"], ["2026-12-12", "C"]]);
});

test("keeps the titles that may change a payroll and drops the health products and appointments", () => {
  for (const title of [
    "Décret n° 2026-1082 du 25 novembre 2026 portant relèvement du salaire minimum de croissance",
    "Arrêté du 18 novembre 2026 portant fixation du plafond de la sécurité sociale pour l'année 2027",
    "LOI n° 2026-1200 du 30 décembre 2026 de financement de la sécurité sociale pour 2027 (1)",
    "Arrêté du 30 novembre 2026 modifiant l'arrêté du 8 juillet 2019 relatif aux modalités d'imputation de la réduction de cotisations patronales",
    "Arrêté du 4 décembre 2026 modifiant l'arrêté du 9 mai 2017 fixant le salaire minimum des journalistes professionnels auteurs d'images fixes rémunérés à la pige",
    "Décret révisant le barème des saisies et cessions des rémunérations",
    "Décret n° 2026-1129 du 2 décembre 2026 incluant la contribution de l'employeur aux garanties complémentaires des salariés dans les revenus professionnels pris en compte pour déterminer le montant du revenu de solidarité active et de la prime d'activité",
  ]) {
    assert.ok(isRelevant(title), title);
  }
  for (const title of [
    "Avis relatif aux prix de spécialités pharmaceutiques publiés en application de l'article L. 162-16-6 du code de la sécurité sociale",
    "Arrêté du 11 décembre 2026 fixant la rémunération complémentaire de La Banque Postale au titre du livret A",
    "Arrêté du 13 novembre 2026 modifiant le calendrier des inscriptions des concours d'accès à l'échelle de rémunération des professeurs",
    "LOI n° 2026-1185 du 16 décembre 2026 visant à améliorer les moyens d'action de l'Agence de gestion et de recouvrement des avoirs saisis et confisqués",
    "Arrêté du 7 décembre 2026 relatif à l'insaisissabilité de biens culturels",
    "Décret n° 2026-1162 du 12 décembre 2026 portant attribution d'une aide exceptionnelle de fin d'année aux bénéficiaires du revenu de solidarité active et aux bénéficiaires de l'allocation de solidarité spécifique, de la prime forfaitaire pour reprise d'activité et de l'allocation équivalent retraite",
  ]) {
    assert.ok(!isRelevant(title), title);
  }
});

test("tells the texts already cited, by id or by number", () => {
  const text = (id: string, title: string) => ({ issue: "", date: "", id, title, nature: "", ministry: "" });
  const cited = new Set(["JORFTEXT000055159295", "2026-1082"]);
  assert.equal(textNumber("Décret n° 2026-1082 du 25 novembre 2026"), "2026-1082");
  assert.ok(isCited(text("JORFTEXT000055143987", "Décret n° 2026-1082 du 25 novembre 2026"), cited));
  assert.ok(isCited(text("JORFTEXT000055159295", "Arrêté du 18 novembre 2026"), cited));
  assert.ok(!isCited(text("JORFTEXT000055240610", "Arrêté du 30 novembre 2026"), cited));
});
