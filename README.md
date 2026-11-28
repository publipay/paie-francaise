# Paie légale française en publicodes

Les **règles légales d’une paie française** (cotisations, assiettes, plafonds, réductions, CSG et CRDS, net imposable, prélèvement à la source…) en langage [publicodes](https://publi.codes), lisibles, datées et versionnées. Le package [`conventions-collectives`](https://www.npmjs.com/package/conventions-collectives) ajoute à ces règles celles des conventions collectives.

> **Bêta.** Tant que dure la bêta, une version déjà publiée peut encore être corrigée ou réécrite. Les versions npm portent le suffixe `-beta` (par exemple `2026.12.1-beta`).

> **Migration en cours.** La première version reprend les règles de [modele-social](https://www.npmjs.com/package/modele-social) 11.1.0 qu’une paie de salarié utilise, sous leurs noms d’origine. Elles seront ensuite rangées sous une racine unique, `paie`, avec les règles de paie que modele-social n’a pas (congés payés, absences, RTT, rupture du contrat…).

## Origine et garantie

Les règles sont dérivées de **modele-social 11.1.0**, le modèle publicodes du système social français maintenu par l’équipe de [mon-entreprise](https://github.com/betagouv/mon-entreprise) (Urssaf, beta.gouv.fr), sous licence MIT. Sont laissés de côté les travailleurs indépendants, les artistes-auteurs, les simulateurs d’aides sociales, l’imposition des entreprises, le barème de l’impôt du foyer et, pour l’instant, les intermittents du spectacle.

Ce n’est **pas une source officielle** : les règles sont fournies sans garantie (voir la licence). Chaque valeur cite sa source juridique dans la documentation de sa règle ou dans les métadonnées de sa version.

## Organisation du dépôt

- `rules/<couche>/<couche>.<année>.<révision>.publicodes` : une version d’une couche de règles, un document de métadonnées (`validFrom`, `sources`) suivi des règles.
- `rules/layers.json` : les couches, dans l’ordre où elles se fusionnent.
- `rules/versions.lock.json` : l’empreinte de chaque version publiée, qui ne change plus.

## Utilisation

```js
import Engine from "publicodes";
import { COMPILED_LAYERS, RULE_LAYERS } from "paie-legale";

const layers = await Promise.all(RULE_LAYERS.map((name) => COMPILED_LAYERS[name].at(-1).loadRules()));
const engine = new Engine(Object.assign({}, ...layers));
```

Chaque couche liste ses versions par date d’effet (`validFrom`) : une application de paie choisit la version en vigueur pour la période calculée.

## Commandes

Node 24 et npm : `npm ci`, `npm test`, `npm run typecheck`, `npm run build`.

## Licence

MIT, voir [LICENSE](LICENSE), qui reprend aussi la licence de modele-social.
