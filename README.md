# Veedels Wächter

A German-language Cologne dashboard built with Vue, TypeScript, Vite, Tailwind CSS, Leaflet and a small PHP API.

## Local development

Requirements: Node.js 24 or newer (Node.js 26 recommended), npm, and PHP 8.1+ with cURL, mbstring, DOM, SimpleXML and ZIP extensions.

```sh
npm install
npm run dev
```

`npm run dev` starts the PHP built-in server (`127.0.0.1:8080`) and Vite together via `concurrently`; Vite proxies `/api` to the PHP server. Open the URL printed by Vite. Run `npm run dev:vite` or `npm run dev:php` to start either one on its own, for example when restarting just one of them. Run `npm run test` for focused tests and `npm run build` for type-checking and a production build.

## Testing

The Vitest suite covers location and collection-date handling, important dashboard interactions, API error handling, and versioning. Component tests simulate external services and do not replace live integration checks. For future behavior changes and bug fixes, add or update focused tests for the affected behavior and relevant edge cases; run `npm run test` and `npm run build` before completing changes.

## Continuous integration

The [CI workflow](.github/workflows/ci.yml) automatically runs `npm run test` and `npm run build` as separate GitHub Actions jobs. It runs on pushes to `dev`, pull requests targeting `dev` or `main`, and merge group events. Renovate targets `dev` and only merges dependency updates after the checks pass; automerging is handled by Renovate rather than GitHub so it does not depend on branch protection being configured for `dev`.

## Development workflow

Work on `dev` and open a pull request from `dev` to `main` when changes are ready. Direct pushes to `main` are blocked.

For pull requests targeting `main`, the PR metadata workflow sets the title to `Version: <version>` using the PR head's `package.json` and replaces the description with the non-merge commit list. It updates both when a PR is opened, reopened or receives new commits, so manual edits to them are overwritten. Pull requests from forks normally have a read-only token and cannot update their metadata automatically.

## Versioning

`npm install` configures this repository to use `.githooks` when the project directory contains Git metadata. Deployments without a `.git` directory or file skip this step. After a Conventional Commit, the post-commit hook bumps the version in `package.json` and amends that same commit, changing its commit ID. `feat:` (also with a scope or `!`) increases the minor version and resets the patch; other Conventional Commit types increase the patch. Digits roll over at 9, so `1.9.9` becomes `2.0.0`. Merge commits and non-Conventional Commit messages are ignored.

The hook skips commits that explicitly change the version and leaves `package.json` untouched when it has remaining staged or unstaged changes. Other staged files are not included in the amended commit. Git hooks are local; each clone must run `npm install`, and commits created without the hook are not versioned automatically. Amendments may require commit signing if configured.

## Plesk deployment

Build the frontend with `npm run build`. Upload the contents of `dist/` to the site's document root and upload `api/index.php` to `api/index.php` under that same root. Enable PHP and the extensions listed above, outbound HTTPS, and a writable system temporary directory for the DWD warning archive. The API does not require a database.

Do not expose PHP error output to visitors. Check server, reverse-proxy and hosting logs separately: application requests use POST bodies for addresses and coordinates, but hosting and upstream services may still record access metadata.

### Optional sharing feeds

The public KVB-Rad, Call a Bike, Dott and Voi feeds work without configuration. For additional feeds, configure these existing 2rad-compatible PHP-FPM environment variables on the server:

- `MOBIDROM_GBFS_CLIENT_SECRET`: enables Bolt via MOBIDROM. `MOBIDROM_GBFS_CLIENT_ID` is optional and defaults to `gbfs-api`.
- `MDD_NRW_API_KEY`: enables Ryde and Lime if the key has access to their datasets.

Keep credentials outside the web root and source control. Feed permissions and current formats must be verified with the providers; the authenticated feeds have not been tested without credentials. A failed or unconfigured provider is marked unavailable, not counted as zero. Carsharing is not yet integrated.

## Data sources and limitations

- **Location:** Photon / OpenStreetMap for address and reverse geocoding. The user confirms the result; GPS or a manually selected map point can be used without a resolved address. The Cologne boundary is the OpenStreetMap [relation 62578](https://www.openstreetmap.org/relation/62578), downloaded 9 December 2026 via Nominatim, © OpenStreetMap contributors, ODbL. Update it when necessary.
- **Map:** OpenStreetMap standard tiles and Leaflet. Follow the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/); availability is not guaranteed. The current base map remains light even when the interface is dark.
- **Weather:** DWD ICON model through Open-Meteo. Current conditions are model values, not measurements at the address. Check [Open-Meteo's terms](https://open-meteo.com/en/terms) for usage limits and commercial use.
- **Warnings:** DWD district CAP status archive, restricted to Cologne warning cell `105315000`. Without a selected location, the dashboard shows warnings for Cologne; with a location, CAP warning polygons are additionally checked against its coordinates. The DWD link defaults to Innenstadt and uses the matching DWD city-district page when the selected Photon district is recognized. Active warnings use their DWD severity color, and a confirmed all-clear is shown in green. Outdated or unreadable archives are reported as unavailable. Warnings are informational and do not replace official DWD notices.
- **River:** PEGELONLINE current water level at Köln in centimetres.
- **Waste:** AWB address and calendar endpoints, including the current and following year. Locations at Raderthalgürtel 4–6d and Leichweg 1, 3 and 5 automatically use Marienhof 1, with a notice. A separate collection address can also be selected manually. These endpoints are not known to be a supported public API; confirm permission and terms with AWB.
- **Pools:** A maintained list of KölnBäder locations is used for air-distance ranking. Today's opening hours are extracted from the linked KölnBäder/eaero widgets; the official page is always linked because exceptions and closures can change. Confirm reuse permission with the providers.
- **Mobility:** GBFS vehicle locations use a fixed 500 m radius and provider-reported availability. The map can be filtered by bikes, scooters and carsharing; all categories are selected by default. Only configured, functioning providers are included; availability can change. Carsharing is explicitly shown as unavailable.

Selected location, optional collection address and theme are stored in the user's browser. Mobility category filters are temporary and reset to all categories when the page is opened again. Data needed for lookups is transmitted to the corresponding external providers; it is not persisted by the application backend. Third-party services have their own privacy and retention policies.
