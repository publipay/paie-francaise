// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * The compilation and the locking of versioned publicodes sources, shared by paie-francaise's
 * layers, the agreements of `conventions-collectives` and the rules versions of an application:
 * a source file holds a metadata document (`validFrom`, `sources`, other fields of its own) and a
 * rules document; a released version is locked by a hash, SHA-256 of `JSON.stringify({ validFrom,
 * rules })` truncated to 16 hex characters, and never changes; the compiled JSON and an index of
 * the versions are written for the browser and the server, which load them without a YAML parser.
 *
 * Node only (file system, YAML): imported by the build scripts, not by the applications.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseAllDocuments } from "yaml";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a value is a valid YYYY-MM-DD date. */
export function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_DATE.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

/** The hash of a value: SHA-256 of its JSON, truncated to 16 hex characters. */
export function contentHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
}

/** A source file, read and checked. */
export type VersionSource = {
  file: string;
  /** The whole metadata document, for the fields of each package. */
  metadata: Record<string, unknown>;
  validFrom: string;
  sources: string[];
  rules: Record<string, unknown>;
  /** The hash of the version: `contentHash({ validFrom, rules })`. */
  contentHash: string;
};

/** Reads a source file: a metadata document with `validFrom` and `sources`, then the rules. */
export function readVersionSource(file: string): VersionSource {
  const documents = parseAllDocuments(readFileSync(file, "utf8"));
  if (!Array.isArray(documents) || documents.length !== 2) {
    throw new Error(`${file}: expected a metadata document and a rules document`);
  }
  for (const document of documents) {
    if (document.errors.length > 0) throw new Error(`${file}: ${document.errors[0]!.message}`);
  }
  const [metadata, rules] = documents.map((d) => d.toJS()) as [unknown, unknown];
  const meta = (typeof metadata === "object" && metadata !== null ? metadata : {}) as Record<string, unknown>;
  if (!isIsoDate(meta.validFrom)) throw new Error(`${file}: validFrom must be a YYYY-MM-DD date`);
  const sources = meta.sources;
  if (!Array.isArray(sources) || sources.length === 0 ||
      !sources.every((source) => typeof source === "string" && source.trim().length > 0)) {
    throw new Error(`${file}: sources must be a non-empty list of legal references`);
  }
  if (typeof rules !== "object" || rules === null || Array.isArray(rules)) {
    throw new Error(`${file}: expected a mapping of publicodes rules`);
  }
  const validFrom = meta.validFrom;
  const ruleMap = rules as Record<string, unknown>;
  return {
    file,
    metadata: meta,
    validFrom,
    sources: sources as string[],
    rules: ruleMap,
    contentHash: contentHash({ validFrom, rules: ruleMap }),
  };
}

/** The `.publicodes` files under a directory, sorted. */
export function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".publicodes"))
    .map((entry) => join(entry.parentPath, entry.name))
    .sort();
}

/**
 * The lock file of the released versions: a hash per key. A new key is locked; a known key must
 * keep its hash; a locked key must still be there (`assertComplete`).
 */
export class VersionLock {
  readonly #file: string;
  readonly #hashes: Record<string, string>;

  constructor(file: string) {
    this.#file = file;
    this.#hashes = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  }

  /** Locks a new version, or checks that a released one has not changed; `where` names its source. */
  check(key: string, hash: string, where: string): void {
    const locked = this.#hashes[key];
    if (locked === undefined) {
      this.#hashes[key] = hash;
      console.log(`Locked new version ${key}`);
    } else if (locked !== hash) {
      throw new Error(
        `${where}: version ${key} is released and must not change (hash ${locked}, now ${hash}). ` +
          "Create a new version instead.",
      );
    }
  }

  /** Every locked key among those `select` keeps must be present. */
  assertComplete(present: Iterable<string>, select: (key: string) => boolean = () => true): void {
    const keys = new Set(present);
    for (const key of Object.keys(this.#hashes)) {
      if (select(key) && !keys.has(key)) throw new Error(`Released version ${key} is missing. Restore its source file.`);
    }
  }

  /** Writes the lock file, its keys sorted. */
  save(): void {
    const sorted = Object.fromEntries(Object.entries(this.#hashes).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(this.#file, `${JSON.stringify(sorted, null, 2)}\n`);
  }
}

/** Compares two versions made of dot-separated numbers (`2026.1`, `2026.11.38`). */
export function compareVersions(a: string, b: string): number {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** A compiled version, for the index. */
export type CompiledVersion = {
  name: string;
  version: string;
  validFrom: string;
  /** Other fields of the index entry, written as JSON before `contentHash` (e.g. `extension`). */
  fields?: Record<string, unknown>;
  contentHash: string;
  sources: string[];
};

/** Empties the output directory. */
export function resetOutput(directory: string): void {
  rmSync(directory, { recursive: true, force: true });
  mkdirSync(directory, { recursive: true });
}

/** Writes the compiled rules of a version as `<name>.<version>.json`. */
export function writeCompiledRules(directory: string, version: Pick<CompiledVersion, "name" | "version">, rules: unknown): void {
  writeFileSync(join(directory, `${version.name}.${version.version}.json`), `${JSON.stringify(rules, null, 2)}\n`);
}

/**
 * The entries of an index object, one per name in the given order, each listing its versions sorted
 * by effective date then version, with a `loadRules` that imports the compiled JSON.
 */
export function indexEntries(names: readonly string[], versions: readonly CompiledVersion[], ruleType: string): string {
  return names
    .map((name) => {
      const list = versions
        .filter((v) => v.name === name)
        .sort((a, b) => a.validFrom.localeCompare(b.validFrom) || compareVersions(a.version, b.version));
      return (
        `  ${JSON.stringify(name)}: [\n${list
          .map(
            (v) =>
              `    {\n      version: ${JSON.stringify(v.version)},\n` +
              `      validFrom: ${JSON.stringify(v.validFrom)},\n` +
              Object.entries(v.fields ?? {})
                .map(([key, value]) => `      ${key}: ${JSON.stringify(value)},\n`)
                .join("") +
              `      contentHash: ${JSON.stringify(v.contentHash)},\n` +
              `      sources: ${JSON.stringify(v.sources)},\n` +
              `      loadRules: async () =>\n` +
              `        (await import("./${v.name}.${v.version}.json", { with: { type: "json" } }))\n` +
              `          .default as ${ruleType},\n    },`,
          )
          .join("\n")}\n  ],`
      );
    })
    .join("\n");
}
