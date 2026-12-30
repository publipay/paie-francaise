// Copyright (c) 2026 Publipay
// SPDX-License-Identifier: MIT

/**
 * Lists the texts of the Journal officiel ("Lois et Décrets") published since a date whose title
 * may change a payroll: SMIC, social security financing act, ceilings, contributions, general
 * reduction, health insurance, net social amount, withholding tax, etc. Tells which ones the rules
 * already cite (by JORFTEXT id or by number, such as "décret n° 2026-1082").
 *
 * The data comes from the Légifrance API of the DILA, on PISTE (https://piste.gouv.fr), from the
 * summaries of the last issues (consult/lastNJo): create an application subscribed to the
 * Légifrance API and set PISTE_CLIENT_ID and PISTE_CLIENT_SECRET, or store them in the macOS
 * keychain as the generic passwords piste-client-id and piste-client-secret.
 *
 *   node scripts/check-journal-officiel.ts [--since=YYYY-MM-DD] [--all] [--json] [--sandbox]
 *
 * --since defaults to 30 days ago; --all lists every text of the issues, without the filter. The
 * script only reads titles: it neither changes the rules nor tells whether a text changes an
 * amount; read each text before using it.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const RULES_DIR = "rules";

const HOSTS = {
  production: {
    api: "https://api.piste.gouv.fr/dila/legifrance/lf-engine-app",
    token: "https://oauth.piste.gouv.fr/api/oauth/token",
  },
  sandbox: {
    api: "https://sandbox-api.piste.gouv.fr/dila/legifrance/lf-engine-app",
    token: "https://sandbox-oauth.piste.gouv.fr/api/oauth/token",
  },
};

/** Titles that may concern a payroll. */
export const RELEVANT = new RegExp(
  [
    "salaire minimum",
    "minimum garanti",
    "financement de la sécurité sociale",
    "plafond de la sécurité sociale",
    "cotisations?",
    "contributions? (sociales?|patronales?|salariales?|d'assurance|unique|sociale généralisée|au remboursement)",
    "réduction générale",
    "allègements?",
    "exonérations?",
    "montant net social",
    // The resources of these benefits define the net social amount, and the RSA of one person is
    // the sum never garnished: their decrees do not name the payslip.
    "prime d'activité",
    "revenu de solidarité active",
    "complémentaire santé",
    "protection sociale complémentaire",
    "versement santé",
    "L\\. 911-",
    "D\\. 911-",
    "assurance chômage",
    "allocations? d'assurance",
    "garantie des salaires",
    "retraite complémentaire",
    "indemnités? journalières?",
    "arrêts? de travail",
    "congés? payés",
    "congé de (maternité|paternité|naissance)",
    "avantages en nature",
    "frais professionnels",
    "titres?-restaurant",
    "prélèvement à la source",
    "(saisies?|cessions?|saisissab\\S*) .*(rémunérations?|salaires?)",
    "impôt sur le revenu",
    "forfait social",
    "versement mobilité",
    "taxe d'apprentissage",
    "contribution à la formation",
    "aides? à l'embauche",
    "apprenti(s|ssage)? .*(aide|rémunération|salaire)",
    "heures supplémentaires",
    "activité partielle",
    "accidents? du travail .*(taux|tarification)",
    "tarification des risques",
    "épargne salariale",
    "intéressement",
    "partage de la valeur",
    "déclaration sociale nominative",
    "Alsace-Moselle|régime local",
  ].join("|"),
  "i",
);

/** Titles that match RELEVANT but never concern a payroll. */
export const NOISE = new RegExp(
  [
    "spécialités? pharmaceutiques?",
    "produits et prestations",
    "actes et prestations",
    "autorisées à exercer",
    "portant nomination",
    "cessation de fonctions",
    "agences? régionales? de santé",
    "fonds d'intervention régional",
    "dotations?",
    "établissements? de santé",
    "médicaments?",
    "dispositifs? médica",
    "télésurveillance",
    "interprofessionnel",
    "cotisations? interprofessionnelles?",
    "concours financier",
    "praticiens?",
    "fonctionnaires|fonction publique|militaires|magistrats|agents? contractuels|agent territorial",
    "concours",
    "commission du droit local",
    "aide exceptionnelle de fin d'année",
  ].join("|"),
  "i",
);

/** A text of an issue's summary. */
export type JoText = { issue: string; date: string; id: string; title: string; nature: string; ministry: string };

type Summary = { titre?: string; liensTxt?: { id: string; titre: string; nature?: string; ministere?: string }[]; tms?: Summary[] };
type Container = { titre: string; datePubli: number; structure?: Summary };

/** The texts of the issues published on or after the date (YYYY-MM-DD), in summary order. */
export function textsSince(containers: Container[], since: string): JoText[] {
  const texts: JoText[] = [];
  for (const container of containers) {
    const date = new Date(container.datePubli).toISOString().slice(0, 10);
    if (date < since) continue;
    const walk = (node: Summary | undefined): void => {
      for (const link of node?.liensTxt ?? []) {
        texts.push({
          issue: container.titre,
          date,
          id: link.id,
          title: link.titre,
          nature: link.nature ?? "",
          ministry: link.ministere ?? "",
        });
      }
      for (const child of node?.tms ?? []) walk(child);
    };
    walk(container.structure);
  }
  return texts;
}

/** Whether a title may concern a payroll. */
export function isRelevant(title: string): boolean {
  return RELEVANT.test(title) && !NOISE.test(title);
}

/** The number of a decree or act ("2026-1082") in its title, if any. */
export function textNumber(title: string): string | undefined {
  return /n° ?(\d{4}-\d+)/.exec(title)?.[1];
}

/** Every JORFTEXT id and every text number ("n° 2026-1082") the rules' sources cite. */
export function readCitations(dir = RULES_DIR): Set<string> {
  const cited = new Set<string>();
  for (const layer of readdirSync(dir, { withFileTypes: true })) {
    if (!layer.isDirectory()) continue;
    for (const file of readdirSync(join(dir, layer.name))) {
      if (!file.endsWith(".publicodes")) continue;
      const source = readFileSync(join(dir, layer.name, file), "utf8");
      for (const match of source.matchAll(/JORFTEXT\d{12}/g)) cited.add(match[0]);
      for (const match of source.matchAll(/n° ?(\d{4}-\d+)/g)) cited.add(match[1]!);
    }
  }
  return cited;
}

export function isCited(text: JoText, cited: Set<string>): boolean {
  const number = textNumber(text.title);
  return cited.has(text.id) || (number !== undefined && cited.has(number));
}

class Legifrance {
  #token?: string;
  readonly hosts: { api: string; token: string };
  readonly clientId: string;
  readonly clientSecret: string;

  constructor(hosts: { api: string; token: string }, clientId: string, clientSecret: string) {
    this.hosts = hosts;
    this.clientId = clientId;
    this.clientSecret = clientSecret;
  }

  async token(): Promise<string> {
    if (this.#token) return this.#token;
    const response = await fetch(this.hosts.token, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: this.clientId,
        client_secret: this.clientSecret,
        scope: "openid",
      }),
    });
    if (!response.ok) {
      throw new Error(`PISTE token: HTTP ${response.status} ${await response.text()}`);
    }
    this.#token = ((await response.json()) as { access_token: string }).access_token;
    return this.#token;
  }

  async post(path: string, body: object, attempt = 1): Promise<unknown> {
    const response = await fetch(`${this.hosts.api}/${path}`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${await this.token()}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    if (response.status === 401 && attempt === 1) {
      this.#token = undefined;
      return this.post(path, body, attempt + 1);
    }
    if ((response.status === 429 || response.status >= 500) && attempt < 5) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt));
      return this.post(path, body, attempt + 1);
    }
    if (!response.ok) {
      throw new Error(`${path}: HTTP ${response.status} ${await response.text()}`);
    }
    return response.json();
  }

  /** The summaries of the last issues, enough to reach the date (one issue a day at most). */
  async issuesSince(since: string): Promise<Container[]> {
    const days = Math.ceil((Date.now() - Date.parse(since)) / 86_400_000) + 1;
    const response = (await this.post("consult/lastNJo", { nbElement: Math.max(1, days) })) as {
      containers?: Container[];
    };
    return response.containers ?? [];
  }
}

/** A generic password of the macOS keychain, by service name; undefined elsewhere or when absent. */
function keychainSecret(service: string): string | undefined {
  if (process.platform !== "darwin") return undefined;
  try {
    return execFileSync("security", ["find-generic-password", "-s", service, "-w"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim() || undefined;
  } catch {
    return undefined;
  }
}

function printReport(texts: JoText[], cited: Set<string>, since: string, issues: number): void {
  let issue = "";
  for (const text of texts) {
    if (text.issue !== issue) {
      issue = text.issue;
      console.log(`\n${issue}`);
    }
    const mark = isCited(text, cited) ? " [déjà cité]" : "";
    console.log(`  - ${text.title}${mark}`);
    console.log(`    https://www.legifrance.gouv.fr/jorf/id/${text.id}`);
  }
  const fresh = texts.filter((text) => !isCited(text, cited)).length;
  console.log(
    `\n${issues} numéros du Journal officiel depuis le ${since}, ` +
      `${texts.length} textes retenus, dont ${fresh} que les règles ne citent pas.`,
  );
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const flags = new Set<string>();
  for (const arg of args) {
    if (arg.startsWith("--since=")) {
      since = arg.slice("--since=".length);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(since) || Number.isNaN(Date.parse(since))) {
        throw new Error(`--since expects a date YYYY-MM-DD, not ${since}`);
      }
    } else if (["--all", "--json", "--sandbox"].includes(arg)) flags.add(arg);
    else throw new Error(`unknown argument ${arg}`);
  }

  const PISTE_CLIENT_ID = process.env.PISTE_CLIENT_ID || keychainSecret("piste-client-id");
  const PISTE_CLIENT_SECRET = process.env.PISTE_CLIENT_SECRET || keychainSecret("piste-client-secret");
  if (!PISTE_CLIENT_ID || !PISTE_CLIENT_SECRET) {
    throw new Error(
      "set PISTE_CLIENT_ID and PISTE_CLIENT_SECRET, or store them in the macOS keychain as the services " +
        "piste-client-id and piste-client-secret (Légifrance API application on piste.gouv.fr)",
    );
  }
  const api = new Legifrance(
    flags.has("--sandbox") ? HOSTS.sandbox : HOSTS.production,
    PISTE_CLIENT_ID,
    PISTE_CLIENT_SECRET,
  );

  const containers = (await api.issuesSince(since)).filter(
    (container) => new Date(container.datePubli).toISOString().slice(0, 10) >= since,
  );
  const texts = textsSince(containers, since).filter((text) => flags.has("--all") || isRelevant(text.title));
  const cited = readCitations();
  if (flags.has("--json")) {
    console.log(JSON.stringify(texts.map((text) => ({ ...text, cited: isCited(text, cited) })), null, 2));
  } else printReport(texts, cited, since, containers.length);
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
