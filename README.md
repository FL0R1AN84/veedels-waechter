# veedels.wächter

A German-language Cologne dashboard built with Vue, TypeScript, Vite, Tailwind CSS, Leaflet and a small PHP API.

## Local development

Requirements: Node.js 24 or newer (Node.js 26 recommended), npm, and PHP 8.1+ with cURL, mbstring, DOM, SimpleXML and ZIP extensions.

```sh
npm install
npm run dev
```

`npm run dev` starts the PHP built-in server (`127.0.0.1:8080`) and Vite together via `concurrently`; Vite proxies `/api` to the PHP server. Open the URL printed by Vite. Run `npm run dev:vite` or `npm run dev:php` to start either one on its own, for example when restarting just one of them. Run `npm run test` for focused tests and `npm run build` for type-checking and a production build.

The browser icons are based on `public/favicon.svg` and use Lucide's MapPin icon under the ISC license in `public/favicon-license.txt`; update the ICO and PNG variants alongside the SVG when changing the design.

On macOS and Linux, `npm run dev` and `npm run dev:php` optionally load `~/.veedels-waechter.env` into the PHP server environment. To enable the MOBIDROM sharing feeds locally, put `MOBIDROM_GBFS_CLIENT_SECRET='your-client-secret'` in this file and restrict its permissions with `chmod 600 ~/.veedels-waechter.env`. Existing environment variables take precedence. The file is optional; without credentials those providers are unavailable. Keep it outside the project: the PHP development server serves files from the project directory. Restart the server after changing the file.

## Testing

The Vitest suite covers location and collection-date handling, important dashboard interactions, API error handling, and versioning. Component tests simulate external services and do not replace live integration checks. For future behavior changes and bug fixes, add or update focused tests for the affected behavior and relevant edge cases; run `npm run test` and `npm run build` before completing changes.

## Continuous integration

The [CI workflow](.github/workflows/ci.yml) installs dependencies with `npm ci`, then runs `npm run test` in one GitHub Actions job and both `npm run build:dev` and `npm run build` in another. It runs on pushes to `dev`, pull requests targeting `dev` or `main`, and merge group events. Renovate targets `dev` and only merges dependency updates after the checks pass; automerging is handled by Renovate rather than GitHub so it does not depend on branch protection being configured for `dev`.

## Development workflow

Work on `dev` and open a pull request from `dev` to `main` when changes are ready. Direct pushes to `main` are blocked. Merge the pull request with **Create a merge commit**, not squash or rebase: version calculation relies on the development commits becoming ancestors of `main`.

For pull requests targeting `main`, the PR metadata workflow sets the title to `Version: <version>` using the PR head's `package.json` and replaces the description with the non-merge commit list. It updates both when a PR is opened, reopened or receives new commits, so manual edits to them are overwritten. Pull requests from forks normally have a read-only token and cannot update their metadata automatically.

## Versioning

`npm install` configures the local `.githooks` directory; deployments without Git metadata skip hook setup. After an eligible commit on `dev`, the post-commit hook fetches `origin/main` and derives the next release from Conventional Commits not yet merged into `main`: `feat:` increments minor and resets patch; other Conventional Commit types increment patch. Digits roll over at 9, so `1.9.9` becomes `2.0.0`. Merge commits, non-Conventional Commit messages, `version` and dependency scopes, and commits authored by Renovate or Dependabot are excluded. Dependency updates alone do not trigger a new version.

Both branches store the anticipated final version without a suffix in `package.json` and `package-lock.json`. The development build displays `-rc`; the production build displays the final version. When needed, the hook updates both files and creates a separate `chore(version): update version` commit automatically. It does not amend commits or overwrite uncommitted changes to those files. If a later feature changes a patch release into a minor release, another version commit is created.

The original commit succeeds even if the post-commit hook fails; errors are reported in Git output. In that case, fix the error and run `npm run version:prepare` to retry. If the hook wrote files but could not commit them, review and commit those files manually as `chore(version): update version`. The pre-push hook validates the committed version and stops an incorrect push; it does not edit files. Both hooks require GitHub connectivity, and local hooks do not run for GitHub merges or bot updates. CI also validates the version and lockfile for pull requests to `main`.

The local Vite development server displays the RC automatically. For deployed builds, the build command selects the channel: use `npm run build:dev` for the `dev` site and `npm run build` for `main`. Both the prerendered HTML and browser bundle use the same channel. The build does not infer a Git branch, so configure the correct command for each deployment; deploying a production build to the dev site will not display `-rc`.

## Plesk deployment

Build the frontend with `npm run build`. Upload the contents of `dist/` to the site's document root and upload `api/index.php`, `api/cambio.php` and `api/gbfs.php` to the `api/` directory under that same root. Enable PHP and the extensions listed above, outbound HTTPS, and a writable system temporary directory for the DWD warning archive. The API does not require a database.

For Git-based deployments, commit and deploy `package.json` and `package-lock.json` together. After changing dependencies or manually changing the package version, run `npm install` locally and commit the updated lockfile. Use Node.js 24 or newer in Plesk.

Before publishing, check `src/legal-contact.ts` (the email address is entered as separate local part and domain) and have both legal pages reviewed, including whether a person responsible for journalistic-editorial content must be named. Verify and complete the privacy policy's hosting setup, retention periods, legal bases, recipients, and any international transfers rather than assuming them from the code. The build prerenders both Vue pages into standalone directory index files in `dist/`, so their content also works without JavaScript. Ensure the web server serves these directory indexes; no SPA rewrite is required. `robots.txt` is also included in `dist/`.

The legal pages and footer links request no indexing or following and `robots.txt` disallows crawling them. These are voluntary crawler directives, not access controls: a crawler blocked by `robots.txt` may not see the pages' `noindex` directives, and a URL can still appear in search results. The email address is assembled in the browser to discourage simple scrapers; without JavaScript it is displayed with `[at]` instead of `@`. This is not encryption and does not protect against automated reading. The other contact details are publicly readable as well.

Do not expose PHP error output to visitors. Check server, reverse-proxy and hosting logs separately: application requests use POST bodies for addresses and coordinates, but hosting and upstream services may still record access metadata.

### Optional sharing feeds

The public KVB-Rad, Call a Bike, Dott and Flinkster feeds work without configuration. Voi Köln, Bolt and cambio use MOBIDROM and the same credentials as 2rad, but these must also be configured in this application's PHP-FPM environment:

- `MOBIDROM_GBFS_CLIENT_SECRET`: enables Voi Köln, Bolt and cambio via MOBIDROM. `MOBIDROM_GBFS_CLIENT_ID` is optional and defaults to `gbfs-api`.

Keep credentials outside the web root and source control. The map distinguishes unavailable providers from working feeds with stale data: stale vehicle locations remain visible with their data timestamp, while unavailable providers are not counted as having zero vehicles. Provider labels identify common causes such as an unconfigured secret, failed authentication, an unreachable source, an upstream HTTP/server error, or an invalid response. Plesk PHP logs use entries such as `GBFS provider=Bolt state=stale reason=feed_older_than_3600_seconds last_updated=... age_seconds=...` and `API service=GBFS_Bolt_feed state=error reason=... detail=...`; these distinguish stale data from actual request and processing failures. Never share log lines containing credentials or tokens.

## Data sources and limitations

The overview refresh button reloads the cards and warnings independently of the sharing map. Its displayed time is the completion time of the fetch, not the measurement time of each source; errors or an unfinished waste-address lookup are marked as incomplete.

- **Location:** Photon / OpenStreetMap for address and reverse geocoding. Address search results with house numbers appear first; the user confirms the result. If GPS reverse geocoding finds no house number, the app requests one fresh GPS position and tries reverse geocoding again; the previous suggestions remain available if the retry fails or returns no results. GPS or a manually selected map point can be used without a resolved address. The Cologne boundary is the OpenStreetMap [relation 62578](https://www.openstreetmap.org/relation/62578), downloaded 9 December 2026 via Nominatim, © OpenStreetMap contributors, ODbL. Update it when necessary.
- **Map:** OpenStreetMap standard tiles and Leaflet. Follow the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/); availability is not guaranteed. The current base map remains light even when the interface is dark.
- **Weather:** DWD ICON model through Open-Meteo. Current conditions are model values, not measurements at the address. Clear and cloudy weather icons change at the local sunrise and sunset supplied by Open-Meteo; if those times are unavailable, a neutral icon is used. Check [Open-Meteo's terms](https://open-meteo.com/en/terms) for usage limits and commercial use.
- **Warnings:** DWD district CAP status archive, restricted to Cologne warning cell `105315000`. Without a selected location, the dashboard shows warnings for Cologne; with a location, CAP warning polygons are additionally checked against its coordinates. The DWD link defaults to Innenstadt and uses the matching DWD city-district page when the selected Photon district is recognized. Active warnings use their DWD severity color, and a confirmed all-clear is shown in green. Outdated or unreadable archives are reported as unavailable. Warnings are informational and do not replace official DWD notices.
- **Veedel highlights:** The next KölnTag is calculated from the first Thursday of each month, skipping public holidays, and linked to the municipal museums' programme. Carnival dates are calculated locally from Easter. Veedel boundaries in `src/data/veedel-boundaries.json` are the 86 OpenStreetMap administrative district polygons (© OpenStreetMap contributors, ODbL 1.0), simplified with a 5 m tolerance; a location includes neighborhoods within 250 m, so events in adjacent Veedel are visible near borders. Address labels include the best matching Veedel to distinguish streets and house numbers shared across neighborhoods. Raderthalgürtel 4–6d explicitly includes both Zollstock and Raderthal and prioritizes Zollstock events. The curated events in `src/data/veedel-events.ts` link to their sources; the events card shows up to 15 upcoming street, neighborhood, and Christmas-market events, including events in progress. Events in the selected Veedel come first, followed by other matching events with known venue coordinates within 1.5 km air distance; each group is sorted by start date, then air distance where available. Route streets are used for matching events to addresses, not displayed. Verify annual dates and routes with organizers before updating the dataset. See [RECURRING-EVENT-SOURCES.md](./RECURRING-EVENT-SOURCES.md) for the annual event sources and update workflow. KVB disruption and construction information, citywide events from koeln.de, and the city's public issue-reporting form are external links.
- **River:** PEGELONLINE current water level at Köln in centimetres. The trend compares it with the most recent earlier measurement within one hour; if no comparison is available, the trend is reported as unavailable.
- **Waste:** AWB address and calendar endpoints, including the current and following year. Locations at Raderthalgürtel 4–6d and Leichweg 1, 3 and 5 automatically use Marienhof 1, with a notice. A separate collection address can also be selected manually. These endpoints are not known to be a supported public API; confirm permission and terms with AWB.
- **Pools:** A maintained list of KölnBäder locations is used for air-distance ranking. Today's opening hours are extracted from the linked KölnBäder/eaero widgets; the official page is always linked because exceptions and closures can change. Confirm reuse permission with the providers.
- **Mobility:** GBFS locations and carsharing stations are fetched within 1,000 m, with a locally saved display radius of 500 m (default), 750 m or 1,000 m. Availability is provider-reported. Cambio station and vehicle counts come from [MOBIDROM's cambio Rheinland feed](https://www.mobilitaetsdaten.nrw/api/ckan/dataset/cambio-rheinland), © cambio Rheinland – STATTAUTO Köln Gesellschaft für Car Sharing mbH, [Datenlizenz Deutschland – Namensnennung 2.0](https://www.govdata.de/dl-de/by-2-0). The catalogue describes the feed as static; the reported counts do not guarantee bookable vehicles. Available counts are displayed for statuses up to one hour old, including empty stations. Older or unavailable status data is shown without counts and with a warning and the oldest known status timestamp; counts also expire while the page remains open. [Flinkster stations from MobiData BW](https://mobidata-bw.de/dataset/carsharing) are shown without counts because its catalogue describes their data as non-dynamic; stations can be changed or closed. The dataset uses Datenlizenz Deutschland – Namensnennung 2.0. Refreshing the mobility data or reloading the page retrieves newer data. The map, nearby list and counts can be filtered by bikes, scooters, carsharing and individual providers; all are selected by default and changes are saved locally. Only configured, functioning providers are included; availability can change.

The map's information buttons list the feeds used for each vehicle type: nextbike for KVB-Rad, MobiData BW for Call a Bike and Flinkster, Dott directly, and MOBIDROM for Voi, Bolt and cambio. Carsharing status warnings and attributions appear in its information panel. Station popups link to the provider's station page when the feed supplies a secure web URL; Flinkster's feed currently has no station links, so its popups link to the Cologne locations overview instead.

Selected location, optional collection address, theme and mobility filters are stored in the user's browser. The design follows the operating system; a manual choice remains active until the system design changes. Data needed for lookups is transmitted to the corresponding external providers; it is not persisted by the application backend. Third-party services have their own privacy and retention policies.
