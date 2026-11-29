# paie-francaise

The legal rules of a French payroll in publicodes, derived from modele-social 11.1.0 (MIT), extended by the package `conventions-collectives` and used by Publipay. The design and the migration from modele-social are in publipay's `src/payroll-core/docs/own-social-model.md`, with the correspondence table of the rule names (`own-social-model-names.csv`).

- Use Node 24 and npm. Run `npm ci`, `npm test`, `npm run typecheck`, and `npm run build`.
- Write identifiers, code comments, and commit messages in English. Publicodes rule names and legal references stay in French; the README is in French.
- Sources live in `rules/<layer>/<layer>.<year>.<revision>.publicodes`: a metadata document (`validFrom`, `sources`) followed by a rules document. `rules/layers.json` lists the layers in merge order; a layer is compiled only if listed, and two layers never define the same rule.
- Released versions in `rules/versions.lock.json` are immutable and must never be removed: a correction or a new rate is a new version. Exception while Publipay is in beta (see the workspace `AGENTS.md`): with the user's explicit go, published versions may be rewritten in place and their lock entries regenerated.
- A correction of a rule of this package is written in the rule itself, never as a `remplace` from another rule: the totals and bases list their elements. The only `remplace` left are modele-social's own (special schemes, apprentices, interns, JEI, flat-rate bases) and the full employer share of the health insurance of a part-time employee (`complémentaire santé . prise en charge intégrale . taux employeur`), which must win over the share payroll-core enters. `remplace` stays the way `conventions-collectives` extends the package.
- Hash algorithm, shared with `conventions-collectives`: SHA-256 of `JSON.stringify({ validFrom, rules })`, truncated to 16 hex characters.
- Every figure cites its legal source (Légifrance, BOSS, Urssaf), in the rule's `références` or the version's `sources`; read the legal text itself, never a secondary site.
- `test/modele-social.test.ts` compares every rule with modele-social 11.1.0 (a dev dependency) for employees' situations; a rule changed on purpose is listed there with its reason.
- No dependency on an application: the selection of the version for a payroll period, the case values and the payroll calculation stay in the application.
- Generated JSON and the layer index live in `src/compiled/` and are not committed. Build before packing.
- A Git tag `v*` is published to npm by running `.github/workflows/publish.yml` by hand on that tag (`gh workflow run publish.yml --ref vYYYY.MM.N-beta -f dry_run=false`); the workflows run by hand only (`workflow_dispatch`). While in beta, tag `vYYYY.MM.N-beta`, `YYYY.MM` the year and month of the release, `N` the next increment within that month (restarting at 1 each month). Publish it before the `conventions-collectives` release that depends on it.
