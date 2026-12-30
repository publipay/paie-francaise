// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

import type { Rule } from "publicodes";

/** An immutable version of a rule layer of paie-francaise. */
export type RuleLayerVersion = {
  version: string;
  /** Date from which the version applies (YYYY-MM-DD). */
  validFrom: string;
  /** SHA-256 of `JSON.stringify({ validFrom, rules })`, truncated to 16 hex characters. */
  contentHash: string;
  sources: readonly string[];
  loadRules: () => Promise<Record<string, Rule>>;
};

export { COMPILED_LAYERS, PACKAGE_VERSION, RULE_LAYERS } from "./compiled/index.ts";
