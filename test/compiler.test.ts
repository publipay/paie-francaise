// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/** The shared compilation and locking of versioned publicodes sources. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { compareVersions, contentHash, indexEntries, readVersionSource, VersionLock } from "../src/compiler.ts";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "paie-francaise-compiler-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const METADATA = "validFrom: 2026-01-01\nsources:\n  - Référence légale\n---\n";
const RULES = "paie . exemple:\n  valeur: 1\n";

describe("readVersionSource", () => {
  it("reads the metadata and the rules, and hashes them with the historical algorithm", () => {
    const file = join(dir, "exemple.2026.1.publicodes");
    writeFileSync(file, METADATA.replace("---", "extension: 2026-02-01\n---") + RULES);
    const source = readVersionSource(file);
    assert.equal(source.validFrom, "2026-01-01");
    assert.deepEqual(source.sources, ["Référence légale"]);
    assert.equal(source.metadata.extension, "2026-02-01");
    assert.deepEqual(source.rules, { "paie . exemple": { valeur: 1 } });
    const expected = createHash("sha256")
      .update(JSON.stringify({ validFrom: "2026-01-01", rules: { "paie . exemple": { valeur: 1 } } }))
      .digest("hex")
      .slice(0, 16);
    assert.equal(source.contentHash, expected);
    assert.equal(contentHash({ validFrom: "2026-01-01", rules: source.rules }), expected);
  });

  it("refuses a source without its effective date, its sources or its rules", () => {
    const write = (content: string) => {
      const file = join(dir, "exemple.2026.1.publicodes");
      writeFileSync(file, content);
      return () => readVersionSource(file);
    };
    assert.throws(write("sources: [a]\n---\n" + RULES), /validFrom must be a YYYY-MM-DD date/);
    assert.throws(write("validFrom: 2026-02-30\nsources: [a]\n---\n" + RULES), /validFrom must be a YYYY-MM-DD date/);
    assert.throws(write("validFrom: 2026-01-01\nsources: []\n---\n" + RULES), /sources must be a non-empty list/);
    assert.throws(write(METADATA + "- a\n"), /expected a mapping of publicodes rules/);
    assert.throws(write(RULES), /expected a metadata document and a rules document/);
  });
});

describe("VersionLock", () => {
  it("locks new versions, refuses a change and a missing version", () => {
    const file = join(dir, "versions.lock.json");
    const lock = new VersionLock(file);
    lock.check("exemple.2026.2", "bbbbbbbbbbbbbbbb", "b");
    lock.check("exemple.2026.1", "aaaaaaaaaaaaaaaa", "a");
    lock.save();
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, "utf8"))), ["exemple.2026.1", "exemple.2026.2"]);
    const reopened = new VersionLock(file);
    reopened.check("exemple.2026.1", "aaaaaaaaaaaaaaaa", "a");
    assert.throws(() => reopened.check("exemple.2026.1", "cccccccccccccccc", "a"), /is released and must not change/);
    assert.throws(() => reopened.assertComplete(["exemple.2026.1"]), /exemple\.2026\.2 is missing/);
    reopened.assertComplete(["exemple.2026.1"], (key) => key.endsWith(".1"));
  });
});

describe("versions", () => {
  it("compares versions by their numbers", () => {
    assert.ok(compareVersions("2026.2", "2026.10") < 0);
    assert.ok(compareVersions("2026.11.38", "2026.11.4") > 0);
    assert.equal(compareVersions("2026.1", "2026.1"), 0);
  });

  it("lists each name's versions by effective date in the index", () => {
    const entries = indexEntries(
      ["exemple"],
      [
        { name: "exemple", version: "2026.2", validFrom: "2026-07-01", contentHash: "b", sources: ["s"] },
        { name: "exemple", version: "2026.1", validFrom: "2026-01-01", fields: { extension: "2026-02-01" }, contentHash: "a", sources: ["s"] },
      ],
      "Record<string, Rule>",
    );
    assert.ok(entries.indexOf('"2026.1"') < entries.indexOf('"2026.2"'));
    assert.match(entries, /validFrom: "2026-01-01",\n {6}extension: "2026-02-01",\n {6}contentHash: "a"/);
  });
});
