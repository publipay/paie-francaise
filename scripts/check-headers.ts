// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * Checks that every source file of the repository starts with the copyright header, or adds it with
 * `--fix`: the TypeScript files and the publicodes sources, where it is a comment that the hash of a
 * released version does not cover. The JSON, Markdown, YAML and HTML files have none.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const LINES = ["Copyright (c) 2026 Publipay", "SPDX-License-Identifier: MIT"];
const SOURCE = /\.(ts|tsx|mts|mjs|publicodes)$/;

const headerOf = (file: string) => LINES.map((line) => `${file.endsWith(".publicodes") ? "#" : "//"} ${line}\n`).join("");

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\0")
  .filter((file) => SOURCE.test(file) && existsSync(file));

const fix = process.argv.includes("--fix");
const missing: string[] = [];
for (const file of files) {
  const content = readFileSync(file, "utf8");
  if (content.startsWith(headerOf(file))) continue;
  if (fix) writeFileSync(file, `${headerOf(file)}\n${content}`);
  else missing.push(file);
}

if (missing.length > 0) {
  console.error(`Missing copyright header (npm run check-headers -- --fix):\n${missing.join("\n")}`);
  process.exit(1);
}
