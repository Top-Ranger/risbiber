<div align="center">
  <img src="logo.svg" alt="Risbiber logo: a beaver in sunglasses above the word rizz" width="128" height="128">
  <h1>risbiber</h1>
</div>

Risbiber is a client-only RIS and NBIB reference converter. Paste records in either format into the browser and receive BibTeX or biblatex syntax suitable for Biber. Conversion happens in memory on the device; there is no application backend, account, analytics, or upload.

## Logo and wordplay

**Risbiber** is a bilingual pun: **ris** is read as **rizz** (“charisma” or “charm”), while **Biber** is the German word for **beaver**.

The logo shows a confident beaver in sunglasses—the “rizz” part—with buck teeth and a flat tail that identify it as a beaver. The **rizz** wordmark below reinforces the joke: literally, a beaver with rizz.

## Features

- Two output modes selected with a switch: traditional **BibTeX** and **biblatex (Biber)**.
- Configurable Biber publication-date precision: full date or year only.
- Automatic RIS/NBIB detection, multiple records per input, common RIS reference types, repeated authors and keywords, continuation lines, and CRLF input.
- Readable, deterministic, unique citation keys.
- File upload and drag-and-drop for `.ris`, `.nbib`, and `.txt` files, with text-file validation.
- Duplicate record detection (same author, title, and year).
- DOI and URL format validation warnings.
- English and German UI languages, with browser-language detection.
- Light and dark themes, with system-theme detection and a manual toggle.
- Copy and `.bib` download actions.
- Configurable privacy policy, legal notice, source link, default language, and default format.
- No third-party JavaScript dependencies, CDNs, web fonts, build step, or network requests for conversion.

## Run locally

Node.js 20 or newer is required only for the included static server and the tests. The application itself runs in a browser.

```sh
npm start
```

Open [the local risbiber page](http://127.0.0.1:3000). The server listens on `127.0.0.1` only. Set `PORT` to use a different local port:

```sh
PORT=8080 npm start
```

There is nothing to install and no build command to run. Serve the repository root with any static HTTP server if you prefer another local server. ES modules should be served over HTTP rather than opened through `file://`.

## Use

1. Paste RIS data containing `TY  - ...` records or NBIB data containing `PMID- ...` records into **RIS or NBIB input**, or click **Upload .ris/.nbib** / drag and drop a file onto the input area. The format is detected automatically, and multiple records are supported.
2. Choose **BibTeX** or **biblatex (Biber)**.
3. Edit the input or select **Convert**. Conversion also runs automatically after a short pause.
4. For Biber output, choose **Full date** or **Year only** for the publication date. This choice lasts for the current session; access dates (`urldate`) remain unchanged.
5. Copy the output or download it as a `.bib` file.

### Input-format policy

RIS and NBIB are the only supported input formats for now; no additional formats are being added in the current scope. Each text field or uploaded file must contain only one of those formats, detected automatically—users never select it. Multiple records of the detected format are accepted.

Mixed RIS and NBIB input is rejected with an explanation because the formats share tag syntax and mixed record boundaries would be ambiguous. Additional input formats require an explicit project decision and corresponding documentation updates.

The **Load example** button provides a working RIS sample. Parser warnings are shown below the editors; a missing final RIS `ER` is converted with a warning rather than silently discarded. NBIB records can be separated by blank lines or a new `PMID` tag. The converter also warns about duplicate records, malformed DOIs, unknown tags, and URLs without an `http://` or `https://` scheme.

### Output modes

Biber is a bibliography processor, not a separate citation-file syntax. The **biblatex (Biber)** option therefore emits biblatex-flavored `.bib` files for Biber; it does not execute Biber or require a TeX installation.

| Input information | BibTeX mode | biblatex/Biber mode |
| --- | --- | --- |
| Journal title | `journal` | `journaltitle` |
| Publication date | `year` | `date`, with full precision or year only |
| Place | `address` | `location` |
| Thesis institution | `school` | `institution` |
| Chapters | `@inbook` | `@incollection` |
| Theses | `@phdthesis` | `@thesis` |
| Reports | `@techreport` | `@report` |
| Online resources | `@misc` | `@online` |
| Access date | omitted | `urldate` |

Common fields include authors, editors, title, container title, volume, issue, pages, edition, series, publisher, DOI, URL, ISBN/ISSN, abstract, keywords, language, and notes. NBIB support currently targets PubMed journal records and normalizes them into the shared converter model. See [the architecture document](docs/architecture.md) for the complete mapping, supported NBIB tags, and conversion pipeline.

## Configuration

Copy [`config/site.config.example.js`](config/site.config.example.js) to create your local, gitignored site configuration:

```sh
cp config/site.config.example.js config/site.config.js
```

Edit `config/site.config.js` to configure the site without changing the converter. If the file is missing, the application uses the example configuration and displays a warning.

- `defaultLanguage` and `languages`: available UI languages. Add a catalog in `locales/` and register it in `src/i18n.js` when adding a language.
- `defaultFormat`: `bibtex` or `biber`.
- `defaultBiberDateFormat`: `full` (the default) or `year`; used when the session starts and ignored for BibTeX output.
- `defaultTheme`: `system`, `light`, or `dark`.
- `sourceUrl`: source-code link shown in the footer; an empty value hides it.
- `privacyPolicy` and `legalNotice`: text keyed by language. Empty text hides the corresponding footer button. Add the operator's actual legal notice before deploying publicly; no legal identity is invented by the project.

Language, theme, and format preferences are stored under `risbiber.*` keys in browser local storage. RIS/NBIB input and generated output are never written to local storage, cookies, or a server.

Editing `config/site.config.js` is **configuration, not a modification** of the program under AGPL-3.0-or-later. Changing these operator-specific values (privacy policy text, legal notice, default language, source URL, etc.) does not trigger the AGPL's copyleft obligations for the rest of the codebase. The AGPL applies to modifications of the program source itself, not to site-specific configuration data.

## Development

```sh
npm test
npm run check
```

The tests use Node's built-in test runner and require no packages. The converter is split into pure modules so it can be tested without a browser. See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution rules and [docs/architecture.md](docs/architecture.md) for module boundaries and security constraints.

## License

Risbiber is distributed under the GNU Affero General Public License, version 3 or (at your option) any later version. See [LICENSE](LICENSE). First-party JavaScript is covered by that license. Third-party dependency licenses, if any are ever added, belong in [`licence/`](licence/README.md).

Operator configuration in `config/site.config.js` (copied from `config/site.config.example.js`) is treated as configuration data, not as a derivative work or modification of the program. Editing those values — privacy policy text, legal notice, default language, default format, theme, source URL — does not constitute a modification under the AGPL and does not trigger its source-disclosure requirements. The AGPL's obligations apply to changes in the application source code (`src/`, `server.mjs`, `index.html`, `styles.css`, etc.), not to deployment-specific configuration.
