# Paie française en publicodes

Les **règles d’une paie française** (cotisations, assiettes, plafonds, réductions, CSG et CRDS, net imposable, prélèvement à la source…) en langage [publicodes](https://publi.codes), lisibles, datées et versionnées. Le package [`conventions-collectives`](https://www.npmjs.com/package/conventions-collectives) ajoute à ces règles celles des conventions collectives.

> **Bêta.** Tant que dure la bêta, une version déjà publiée peut encore être corrigée ou réécrite. Les versions npm portent le suffixe `-beta` (par exemple `2026.12.1-beta`).

**[Parcourir les règles](https://publipay.github.io/paie-francaise/)** : la hiérarchie des règles sous `paie`, avec pour chacune sa documentation, sa définition, les règles qu’elle utilise et celles qui l’utilisent, son ancien nom dans modele-social et les versions de sa couche.

**[Parcourir les conventions collectives](https://publipay.github.io/conventions-collectives/)** : les règles du package `conventions-collectives`, par thème et par convention, sur la même présentation.

Toutes les règles sont rangées sous une racine unique, `paie`, une couche par enfant de `paie` (période, contrat, salaire, cotisations, net…), avec les règles de paie que modele-social n’a pas : congés payés, absences, RTT, avantages en nature, frais professionnels, rupture du contrat, complémentaire santé…

## Les règles

Chaque couche regroupe les règles d’un enfant de `paie`, dans l’ordre de `rules/layers.json` :

- **`période`** et **`date`** : le mois calculé, ses bornes et le nombre de semaines par mois.
- **`contrat`** : type de contrat (CDI, CDD, apprentissage, professionnalisation, stage), date d’embauche, ancienneté, statut cadre, salaire de base et temps de travail prévu.
- **`convention collective`** : le point d’accroche des conventions collectives, que le package `conventions-collectives` complète.
- **`employeur`** : effectif, établissement, ratio d’alternants, association à but non lucratif, date de création.
- **`paramètres`** : les valeurs légales datées (plafond de la sécurité sociale, SMIC, durée légale du travail, barèmes des avantages en nature, majorations minimales des heures supplémentaires et du 1er mai, prévoyance des cadres).
- **`temps de travail`** : quotité, heures effectives, heures supplémentaires et complémentaires, RTT et repos compensateur.
- **`salaire`** : taux horaire, primes (activité, ancienneté, fin d’année), heures supplémentaires et complémentaires payées, contrôle du minimum légal.
- **`absences`** : retenues pour absence, absences rémunérées, maintien de salaire légal, indemnités journalières et subrogation, activité partielle, préavis non effectué.
- **`congés payés`** : acquisition, report en cas de maladie, fractionnement, indemnité de congés (maintien de salaire ou règle du dixième) et indemnité compensatrice.
- **`avantages en nature`** : nourriture, outils numériques et autres avantages.
- **`frais`** : titres-restaurant, trajets domicile-travail (abonnement de transports publics, prime de transport, frais de carburant et de recharge, forfait mobilités durables), indemnités kilométriques, allocations forfaitaires de repas et de télétravail dans les limites du BOSS, frais sur justificatifs.
- **`rupture`** : préavis légal, salaire de référence, indemnité légale ou conventionnelle de licenciement, rupture conventionnelle et départ ou mise à la retraite, leur régime social et la contribution patronale, indemnités de fin de CDD.
- **`partage de la valeur`** : la prime de partage de la valeur, ses limites d’exonération, son régime fiscal et son forfait social.
- **`complémentaire santé`** : dispenses d’adhésion, versement santé, prise en charge intégrale du temps partiel, couverture facultative des ayants droit.
- **`cotisations`** : maladie, vieillesse, retraite complémentaire Agirc-Arrco (CEG, CET, APEC), famille, chômage et AGS, accidents du travail, CSG et CRDS, prévoyance, contributions patronales (FNAL, CSA, versement mobilité, formation professionnelle, CPF des CDD, taxe d’apprentissage, PEEC, dialogue social, forfait social) et réductions (réduction générale dégressive unique, heures supplémentaires, Acre, JEI, Lodeom), et l’abattement de 20 % des taux des journalistes.
- **`régimes spécifiques`** : Alsace-Moselle, impatriés, déduction forfaitaire spécifique, taux réduits de certaines professions, apprentis, taxe sur les salaires.
- **`assiettes`** : salaire brut, assiette des cotisations, assiette forfaitaire et plafond de la sécurité sociale proratisé.
- **`impôt`** : revenu imposable et prélèvement à la source (taux personnalisé ou taux neutre, domiciliation fiscale à l’étranger).
- **`net`** : net social, net imposable, net avant impôt et net à payer ; part saisissable du salaire (saisies, cessions).
- **`coût employeur`** : le coût total pour l’employeur, aides à l’embauche comprises (emploi franc…).

## Origine et garantie

Les règles sont dérivées de **modele-social 11.1.0**, le modèle publicodes du système social français maintenu par l’équipe de [mon-entreprise](https://github.com/betagouv/mon-entreprise) (Urssaf, beta.gouv.fr), sous licence MIT. Sont laissés de côté les travailleurs indépendants, les artistes-auteurs, les simulateurs d’aides sociales, l’imposition des entreprises, le barème de l’impôt du foyer et, pour l’instant, les intermittents du spectacle.

La migration depuis modele-social est terminée : le package ne le suit plus et évolue par ses propres versions de couches. Un test compare encore les règles reprises à modele-social 11.1.0 pour des situations de salariés, et `npm run check-modele-social` liste ce qui change dans ses nouvelles versions, pour contrôle ; ce qui concerne un salarié est repris dans une nouvelle version de couche, après lecture du texte juridique.

Ce n’est **pas une source officielle** : les règles sont fournies sans garantie (voir la licence). Chaque valeur cite sa source juridique dans la documentation de sa règle ou dans les métadonnées de sa version.

## Organisation du dépôt

- `rules/<couche>/<couche>.<année>.<révision>.publicodes` : une version d’une couche de règles, un document de métadonnées (`validFrom`, `sources`) suivi des règles.
- `rules/layers.json` : les couches, dans l’ordre où elles se fusionnent.
- `rules/versions.lock.json` : l’empreinte de chaque version publiée, qui ne change plus.
- `docs/modele-social.csv` : la correspondance des noms de règles entre modele-social 11.1.0 et `paie`.
- `scripts/check-journal-officiel.ts` : `npm run check-journal-officiel [-- --since=AAAA-MM-JJ]` liste les textes du Journal officiel parus depuis une date (30 jours par défaut) dont le titre peut changer une paie (SMIC, loi de financement de la sécurité sociale, plafond, cotisations, réduction générale, complémentaire santé, net social…), en signalant ceux que les règles citent déjà. Il lit les sommaires par l’API Légifrance (PISTE) et ne modifie rien : chaque texte se lit avant d’être repris.
- `scripts/build-site.ts` et `scripts/site/index.html` : la page qui permet de [parcourir les règles](https://publipay.github.io/paie-francaise/), générée dans `site/` par `npm run build-site` et publiée sur GitHub Pages par le workflow `pages.yml`, lancé à la main.

## Utilisation

```js
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "paie-francaise";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1).loadRules()));
const engine = new Engine(Object.assign({}, ...layers));
```

Chaque couche liste ses versions par date d’effet (`validFrom`) : une application de paie choisit la version en vigueur pour la période calculée.

## Commandes

Node 24 et npm : `npm ci`, `npm test`, `npm run typecheck`, `npm run build`, `npm run build-site` (la page des règles, dans `site/index.html`, qui s’ouvre aussi en local).

## Licence

MIT, voir [LICENSE](LICENSE), qui reprend aussi la licence de modele-social.
