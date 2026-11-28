/**
 * Compiles rules/<layer>/<layer>.<year>.<revision>.publicodes into src/compiled/: a metadata
 * document (`validFrom`, `sources`), then the rules. Released versions are locked by a hash in
 * rules/versions.lock.json and must never change; rules/layers.json lists the layers in merge
 * order. The browser and server load the compiled JSON without a YAML parser.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { parseAllDocuments } from "yaml";

const SOURCE_DIR = "rules";
const LOCK_FILE = join(SOURCE_DIR, "versions.lock.json");
const LAYERS_FILE = join(SOURCE_DIR, "layers.json");
const OUTPUT_DIR = join("src", "compiled");
const FILE_NAME = /^([a-z][a-z0-9-]*)\.(\d{4}\.\d+)\.publicodes$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

type Version = {
  name: string;
  version: string;
  validFrom: string;
  contentHash: string;
  sources: string[];
};

const lock: Record<string, string> = existsSync(LOCK_FILE)
  ? JSON.parse(readFileSync(LOCK_FILE, "utf8"))
  : {};
const layers: unknown = JSON.parse(readFileSync(LAYERS_FILE, "utf8"));
if (!Array.isArray(layers) || !layers.every((l) => typeof l === "string" && /^[a-z][a-z0-9-]*$/.test(l)) ||
    new Set(layers).size !== layers.length) {
  throw new Error(`${LAYERS_FILE}: expected a list of distinct layer names`);
}

rmSync(OUTPUT_DIR, { recursive: true, force: true });
mkdirSync(OUTPUT_DIR, { recursive: true });

const versions: Version[] = [];
const owners = new Map<string, string>();
for (const file of readdirSync(SOURCE_DIR, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".publicodes"))
  .map((entry) => join(entry.parentPath, entry.name))
  .sort()) {
  const match = FILE_NAME.exec(basename(file));
  if (!match) throw new Error(`${file}: expected <layer>.<year>.<revision>.publicodes`);
  const [, name, version] = match as unknown as [string, string, string];
  if (dirname(file) !== join(SOURCE_DIR, name)) throw new Error(`${file}: expected the ${SOURCE_DIR}/${name}/ directory`);
  if (!layers.includes(name)) throw new Error(`${file}: layer ${name} is not listed in ${LAYERS_FILE}`);

  const documents = parseAllDocuments(readFileSync(file, "utf8"));
  if (!Array.isArray(documents) || documents.length !== 2) {
    throw new Error(`${file}: expected a metadata document and a rules document`);
  }
  for (const document of documents) {
    if (document.errors.length > 0) throw new Error(`${file}: ${document.errors[0]!.message}`);
  }
  const [metadata, rules] = documents.map((d) => d.toJS()) as [unknown, unknown];
  const validFrom = (metadata as { validFrom?: unknown } | null)?.validFrom;
  if (typeof validFrom !== "string" || !ISO_DATE.test(validFrom) ||
      Number.isNaN(Date.parse(validFrom)) || new Date(validFrom).toISOString().slice(0, 10) !== validFrom) {
    throw new Error(`${file}: validFrom must be a YYYY-MM-DD date`);
  }
  const sources = (metadata as { sources?: unknown } | null)?.sources;
  if (!Array.isArray(sources) || sources.length === 0 ||
      !sources.every((source) => typeof source === "string" && source.trim().length > 0)) {
    throw new Error(`${file}: sources must be a non-empty list of legal references`);
  }
  if (typeof rules !== "object" || rules === null || Array.isArray(rules)) {
    throw new Error(`${file}: expected a mapping of publicodes rules`);
  }
  // Two layers never define the same rule: a change of another layer's rule goes through a new
  // version of that layer. Each layer owns one subtree of `paie` (layerOf).
  for (const rule of Object.keys(rules)) {
    if (layerOf(rule) !== name) throw new Error(`${file}: rule "${rule}" belongs to the layer ${layerOf(rule)}`);
    const owner = owners.get(rule);
    if (owner !== undefined && owner !== name) throw new Error(`${file}: rule "${rule}" is already defined by layer ${owner}`);
    owners.set(rule, name);
  }

  const key = `${name}.${version}`;
  const contentHash = createHash("sha256").update(JSON.stringify({ validFrom, rules })).digest("hex").slice(0, 16);
  if (lock[key] === undefined) {
    lock[key] = contentHash;
    console.log(`Locked new version ${key}`);
  } else if (lock[key] !== contentHash) {
    throw new Error(
      `${file}: version ${key} is released and must not change ` +
        `(hash ${lock[key]}, now ${contentHash}). Create a new version instead.`,
    );
  }
  writeFileSync(join(OUTPUT_DIR, `${key}.json`), `${JSON.stringify(rules, null, 2)}\n`);
  versions.push({ name, version, validFrom, contentHash, sources });
  console.log(`Compiled ${file} (${Object.keys(rules).length} rules)`);
}

const present = new Set(versions.map((v) => `${v.name}.${v.version}`));
for (const key of Object.keys(lock)) {
  if (!present.has(key)) throw new Error(`Released version ${key} is missing. Restore its source file.`);
}
for (const layer of layers) {
  if (!versions.some((v) => v.name === layer)) throw new Error(`${LAYERS_FILE}: layer ${layer} has no version`);
}

const entries = (layers as string[]).map((name) => {
  const list = versions
    .filter((v) => v.name === name)
    .sort((a, b) => a.validFrom.localeCompare(b.validFrom) || compareVersions(a, b));
  return (
    `  ${JSON.stringify(name)}: [\n${list
      .map(
        (v) =>
          `    {\n      version: ${JSON.stringify(v.version)},\n` +
          `      validFrom: ${JSON.stringify(v.validFrom)},\n` +
          `      contentHash: ${JSON.stringify(v.contentHash)},\n` +
          `      sources: ${JSON.stringify(v.sources)},\n` +
          `      loadRules: async () =>\n` +
          `        (await import("./${v.name}.${v.version}.json", { with: { type: "json" } }))\n` +
          `          .default as unknown as Record<string, Rule>,\n    },`,
      )
      .join("\n")}\n  ],`
  );
});
writeFileSync(
  join(OUTPUT_DIR, "index.ts"),
  `// Generated by scripts/compile-rules.ts. Do not edit.
import type { Rule } from "publicodes";
import type { RuleLayerVersion } from "../index.ts";

/** The version of the package, recorded by an application with the results it computes. */
export const PACKAGE_VERSION = ${JSON.stringify(JSON.parse(readFileSync("package.json", "utf8")).version)};

/** The rule layers, in merge order. */
export const RULE_LAYERS = ${JSON.stringify(layers)} as const;

/** Compiled versions of each rule layer, sorted by effective date. */
export const COMPILED_LAYERS: Record<(typeof RULE_LAYERS)[number], readonly RuleLayerVersion[]> = {
${entries.join("\n")}
};
`,
);
writeFileSync(LOCK_FILE, `${JSON.stringify(sortKeys(lock), null, 2)}\n`);

/**
 * The layer of a rule: the child of `paie` it is under, without accents, in lower case and with
 * dashes (`paie . congés payés . indemnité` is in `conges-payes`); the root, its date and its
 * period are in `periode`.
 */
function layerOf(rule: string): string {
  const [root, child] = rule.split(" . ");
  if (root !== "paie") return "";
  if (child === undefined || child === "date" || child === "période") return "periode";
  return child.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’]/g, "").replace(/\s+/g, "-");
}

function compareVersions(a: Version, b: Version): number {
  const [yearA, revisionA] = a.version.split(".").map(Number) as [number, number];
  const [yearB, revisionB] = b.version.split(".").map(Number) as [number, number];
  return yearA - yearB || revisionA - revisionB;
}

function sortKeys(record: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));
}
