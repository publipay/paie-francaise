// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * Watch of modele-social's releases (step 4 of the migration, see publipay's
 * src/payroll-core/docs/own-social-model.md): paie-francaise no longer follows modele-social, but
 * reads its releases as a cross-check. For each version on npm newer than the base of the copy
 * (the `modele-social` dev dependency, 11.1.0), lists the rules added, removed or changed since the
 * base, with their name in paie-francaise (docs/modele-social.csv), and writes the report to
 * reports/modele-social-<version>.md (not committed). What applies to an employee is then taken over
 * as a new layer version, with its legal source read on Légifrance, the BOSS or the Urssaf.
 *
 * Usage: npm run check-modele-social [-- <version>]. The tarball is read without running its code:
 * the rules are the JSON string of dist/index.js.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { compareVersions } from "../src/compiler.ts";

type Rules = Record<string, unknown>;

const PACKAGE = "modele-social";
const base: string = JSON.parse(readFileSync("package.json", "utf8")).devDependencies[PACKAGE];
const baseRules = rulesOf(readFileSync(join("node_modules", PACKAGE, "dist", "index.js"), "utf8"));
const names = namesInPaieFrancaise();

const requested = process.argv[2];
const published: string[] = JSON.parse(execFileSync("npm", ["view", PACKAGE, "versions", "--json"], { encoding: "utf8" }));
const versions = requested !== undefined ? [requested] : published.filter((v) => compareVersions(v, base) > 0);
if (versions.length === 0) {
  console.log(`No ${PACKAGE} release after ${base}.`);
  process.exit(0);
}

mkdirSync("reports", { recursive: true });
for (const version of versions) {
  const directory = mkdtempSync(join(tmpdir(), `${PACKAGE}-`));
  try {
    const tarball = execFileSync("npm", ["pack", `${PACKAGE}@${version}`, "--silent", "--pack-destination", directory], {
      encoding: "utf8",
    }).trim();
    execFileSync("tar", ["-xzf", join(directory, tarball), "-C", directory]);
    const rules = rulesOf(readFileSync(join(directory, "package", "dist", "index.js"), "utf8"));
    const file = join("reports", `${PACKAGE}-${version}.md`);
    writeFileSync(file, report(version, rules));
    console.log(`Wrote ${file}`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

/** The rules of a dist/index.js, from its `export const json = "…"` string, without running it. */
function rulesOf(source: string): Rules {
  const match = /export const json = (?:\/\*@__PURE__\*\/ )?("(?:[^"\\]|\\.)*")/.exec(source);
  if (!match) throw new Error(`${PACKAGE}: no rules found in dist/index.js`);
  return JSON.parse(JSON.parse(match[1]!));
}

/** modele-social's name → paie-francaise's name and the note of the table, from docs/modele-social.csv. */
function namesInPaieFrancaise(): Map<string, { name: string; status: string }> {
  const map = new Map<string, { name: string; status: string }>();
  const [, ...rows] = readFileSync(join("docs", "modele-social.csv"), "utf8").trim().split("\n");
  for (const row of rows) {
    const [from, to, status] = parseCsvRow(row);
    if (from) map.set(from, { name: to ?? "", status: status ?? "" });
  }
  return map;
}

function parseCsvRow(row: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < row.length; index++) {
    const char = row[index]!;
    if (quoted) {
      if (char === '"' && row[index + 1] === '"') {
        cell += '"';
        index++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      cells.push(cell);
      cell = "";
    } else cell += char;
  }
  cells.push(cell);
  return cells;
}

function report(version: string, rules: Rules): string {
  const added = Object.keys(rules).filter((name) => !(name in baseRules)).sort();
  const removed = Object.keys(baseRules).filter((name) => !(name in rules)).sort();
  const changed = Object.keys(rules)
    .filter((name) => name in baseRules && !isDeepStrictEqual(rules[name], baseRules[name]))
    .sort();
  const target = (name: string) => {
    const entry = names.get(name);
    if (entry === undefined) return "absente de la table";
    return entry.name ? `\`${entry.name}\`${entry.status ? ` (${entry.status})` : ""}` : `non reprise${entry.status ? ` (${entry.status})` : ""}`;
  };
  const section = (title: string, list: string[], detail: (name: string) => string) =>
    `## ${title} (${list.length})\n\n${list.length === 0 ? "Aucune.\n" : list.map(detail).join("\n")}\n`;
  return [
    `# ${PACKAGE} ${version} par rapport à ${base}\n`,
    "Les règles de paie-francaise ne suivent plus modele-social : chaque changement qui s'applique à un",
    "salarié est repris dans une nouvelle version de la couche, après lecture du texte légal (Légifrance,",
    "BOSS, Urssaf). Une règle « non reprise » n'est pas dans paie-francaise (hors paie, jamais atteinte,",
    "conventions de modele-social, intermittents) ; la note de la table est entre parenthèses.\n",
    section("Règles modifiées", changed, (name) =>
      `### ${name}\n\nDans paie-francaise : ${target(name)}\n\n` +
        "```diff\n" +
        diffLines(JSON.stringify(baseRules[name], null, 2), JSON.stringify(rules[name], null, 2)) +
        "\n```\n"),
    section("Règles ajoutées", added, (name) => `- \`${name}\`\n\n  \`\`\`json\n  ${JSON.stringify(rules[name])}\n  \`\`\``),
    section("Règles retirées", removed, (name) => `- \`${name}\` : ${target(name)}`),
  ].join("\n");
}

/** A line diff of two texts, enough to read a rule's change. */
function diffLines(before: string, after: string): string {
  const a = before.split("\n");
  const b = after.split("\n");
  const common: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i]![j] = a[i] === b[j] ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
    }
  }
  const lines: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      lines.push(`  ${a[i]}`);
      i++;
      j++;
    } else if (j < b.length && (i === a.length || common[i]![j + 1]! >= common[i + 1]![j]!)) {
      lines.push(`+ ${b[j]}`);
      j++;
    } else {
      lines.push(`- ${a[i]}`);
      i++;
    }
  }
  return lines.join("\n");
}
