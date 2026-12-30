// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * Builds the rules browser published on GitHub Pages: `site/index.html`, a single page with the
 * tree of the rules under `paie` and, for each rule, its documentation, its definition, the rules it
 * uses and those that use it, its name in modele-social 11.1.0 and the versions of its layer that
 * changed it. The data is inlined in the page, so it also opens from the file system.
 *
 * Reads the sources (rules/), not the compiled JSON: run it on its own (`npm run build-site`).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import Engine, { type Rule } from "publicodes";
import { stringify } from "yaml";
import { compareVersions, contentHash, readVersionSource, sourceFiles } from "../src/compiler.ts";

const SOURCE_DIR = "rules";
const TEMPLATE = join("scripts", "site", "index.html");
const OUTPUT_DIR = "site";
const FILE_NAME = /^([a-z][a-z0-9-]*)\.(\d{4}\.\d+)\.publicodes$/;
/** The fields shown apart from the definition. */
const DOCUMENTATION_FIELDS = new Set(["titre", "description", "références", "note"]);

type LayerVersion = { version: string; validFrom: string; sources: string[]; rules: Record<string, unknown> };

const layerNames: string[] = JSON.parse(readFileSync(join(SOURCE_DIR, "layers.json"), "utf8"));
const versionsByLayer = new Map<string, LayerVersion[]>(layerNames.map((name) => [name, []]));
for (const file of sourceFiles(SOURCE_DIR)) {
  const match = FILE_NAME.exec(basename(file));
  if (!match) throw new Error(`${file}: expected <layer>.<year>.<revision>.publicodes`);
  const [, name, version] = match as unknown as [string, string, string];
  const source = readVersionSource(file);
  versionsByLayer.get(name)?.push({ version, validFrom: source.validFrom, sources: source.sources, rules: source.rules });
}
for (const versions of versionsByLayer.values()) {
  versions.sort((a, b) => a.validFrom.localeCompare(b.validFrom) || compareVersions(a.version, b.version));
}

// The rules shown are those of the last version of each layer, as an application loads them by
// default; the history lists the versions of the layer in which each rule changed.
const latest: Record<string, unknown> = {};
for (const [layer, versions] of versionsByLayer) {
  if (versions.length === 0) throw new Error(`layer ${layer} has no version`);
  Object.assign(latest, versions.at(-1)!.rules);
}

const engine = new Engine(latest as Record<string, Rule>, { logger: { log() {}, warn() {}, error() {} } });
const referencesIn = engine.context.referencesMaps.referencesIn as Map<string, Set<string>>;
const uses = new Map<string, string[]>();
const usedBy = new Map<string, Set<string>>();
for (const name of Object.keys(latest)) {
  // Every rule depends on its parents (their applicability): those implicit references are left out.
  const references = [...(referencesIn.get(name) ?? [])]
    .filter((other) => other !== name && other in latest && !name.startsWith(`${other} . `));
  uses.set(name, references.sort());
  for (const other of references) {
    if (!usedBy.has(other)) usedBy.set(other, new Set());
    usedBy.get(other)!.add(name);
  }
}

const modeleSocial = new Map<string, string[]>();
for (const line of readFileSync(join("docs", "modele-social.csv"), "utf8").split("\n").slice(1)) {
  const [old, current] = parseCsvLine(line);
  if (!old || !current) continue;
  const name = current.replace(/ \. \*$/, "");
  if (!modeleSocial.has(name)) modeleSocial.set(name, []);
  modeleSocial.get(name)!.push(old);
}

const rules: Record<string, unknown>[] = [];
for (const [layer, versions] of versionsByLayer) {
  for (const [name, value] of Object.entries(versions.at(-1)!.rules)) {
    const rule = (typeof value === "object" && value !== null ? value : value === null ? {} : { valeur: value }) as Record<string, unknown>;
    const definition = Object.fromEntries(Object.entries(rule).filter(([key]) => !DOCUMENTATION_FIELDS.has(key)));
    rules.push({
      name,
      layer,
      title: typeof rule.titre === "string" ? rule.titre : undefined,
      description: typeof rule.description === "string" ? rule.description.trim() : undefined,
      note: typeof rule.note === "string" ? rule.note.trim() : undefined,
      references: rule["références"] ?? undefined,
      definition: Object.keys(definition).length > 0 ? stringify(definition, { lineWidth: 0 }).trimEnd() : undefined,
      uses: uses.get(name),
      usedBy: [...(usedBy.get(name) ?? [])].sort(),
      modeleSocial: modeleSocial.get(name),
      changes: changes(versions, name),
    });
  }
}

// The commit the page was built from (package.json keeps 1.0.0: a release takes its version from
// its Git tag).
const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const data = {
  generatedAt: new Date().toISOString().slice(0, 10),
  commit,
  layers: layerNames.map((name) => ({
    name,
    versions: versionsByLayer.get(name)!.map(({ version, validFrom, sources }) => ({ version, validFrom, sources })),
  })),
  rules,
};

const json = JSON.stringify(data).replace(/</g, "\\u003c");
const template = readFileSync(TEMPLATE, "utf8");
if (!template.includes("__DATA__")) throw new Error(`${TEMPLATE}: expected the __DATA__ placeholder`);
mkdirSync(OUTPUT_DIR, { recursive: true });
writeFileSync(join(OUTPUT_DIR, "index.html"), template.replace("__DATA__", () => json));
console.log(`Wrote ${join(OUTPUT_DIR, "index.html")} (${rules.length} rules, ${Math.round(json.length / 1024)} KiB of data)`);

/** The versions of a layer in which a rule appeared, changed or was removed. */
function changes(versions: readonly LayerVersion[], name: string): { version: string; validFrom: string; change: string }[] {
  const out: { version: string; validFrom: string; change: string }[] = [];
  let previous: string | undefined;
  for (const { version, validFrom, rules: layerRules } of versions) {
    const hash = name in layerRules ? contentHash(layerRules[name] ?? null) : undefined;
    if (hash !== previous) {
      out.push({ version, validFrom, change: previous === undefined ? "ajoutée" : hash === undefined ? "retirée" : "modifiée" });
    }
    previous = hash;
  }
  return out;
}

/** The fields of a CSV line (double quotes around fields with commas). */
function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index]!;
    if (quoted) {
      if (char === '"' && line[index + 1] === '"') { field += '"'; index++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { fields.push(field); field = ""; }
    else field += char;
  }
  fields.push(field);
  return fields;
}
