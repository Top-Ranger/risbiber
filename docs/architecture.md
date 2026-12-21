# Architecture

## Goals and constraints

Risbiber is a static, browser-only application. The browser owns the complete conversion pipeline; the included Node.js program only serves files over loopback. There is no conversion API, database, telemetry, remote font, CDN, package bundle, or runtime dependency download.

The design favors a small auditable surface: native HTML, CSS, and JavaScript modules; no framework; no build artifact; and no third-party JavaScript. The root `LICENSE` applies to first-party source. The dependency and license procedure is in `licence/README.md`.

## File map

```text
index.html                 Semantic UI and local module entry point
styles.css                 Responsive layout and light/dark design tokens
logo.svg                   Local logo and favicon
src/app.js                 DOM events, preferences, clipboard, download, dialogs
src/input-parser.js        Automatic RIS/NBIB detection and dispatch
src/ris-parser.js          RIS tokenizer and record model
src/nbib-parser.js         NBIB tokenizer and shared-model normalization
src/converter.js           Reference-to-BibTeX/biblatex mapping and serialization
src/i18n.js                Catalog selection and message interpolation
locales/                   English and German UI strings
config/site.config.example.js Example operator configuration and fallback
config/site.config.js      Local operator configuration (gitignored)
server.mjs                 Loopback-only static file server
tests/                     Node built-in unit tests
docs/                      Architecture and project documentation
licence/                   Dependency license notices and AGPL copy
```

## Conversion pipeline

```text
RIS or NBIB textarea
    |
    v
detectInputFormat(source) ----> localized mixed-format or unknown-format error
    |
    +--> parseRis(source) ----> RIS records and syntax warnings
    |
    +--> parseNbib(source) ---> normalized records, syntax and tag warnings
    |
    v
record = { type, fields: [{ tag, value }], startLine }
    |
    v
convertRecords(records, { format, biberDateFormat })
    |
    +--> createCitationKey(record, usedKeys)
    |
    +--> recordFields(record, format)
    |
    +--> tag, duplicate, and value validation warnings
    |
    v
BibTeX or biblatex string ----> output textarea / clipboard / local Blob download
```

RIS and NBIB are the only supported input formats for now; additional formats are out of scope unless separately approved. `src/input-parser.js` detects the format from strong record markers: `TY` for RIS and `PMID` for NBIB. It accepts multiple records of the detected format but requires one format per text field, raising a localized `InputParseError` when both markers occur or neither can be detected. This is intentional: both formats use similar padded tags such as `AU`, `TI`, and `AB`, so mixed input would make record boundaries and continuation lines ambiguous. Users never select the input format.

`src/ris-parser.js` has no DOM or Node dependencies. It recognizes two-character uppercase RIS tags, preserves repeated fields in input order, supports continuation lines, and returns both records and warnings. `TY` starts a record and `ER` finishes it. A new `TY` or end-of-input closes an unterminated record with a warning. Empty input or input without records raises `RisParseError`.

`src/nbib-parser.js` recognizes tags padded to four columns with the hyphen in column five, indented continuation lines, repeated fields, CRLF, and BOM input. A blank line or a new `PMID` finishes the current record, so multiple entries can be pasted into one text field. It normalizes common PubMed journal fields into the shared record model and currently assigns the `JOUR` type. Book-specific and other unmapped fields are reported rather than guessed.

`src/converter.js` is also pure and browser-independent. It exposes `convertInput`, `convertRis`, `convertNbib`, `convertRecords`, citation-key and name helpers, the two `OUTPUT_FORMATS` values, and the two `BIBER_DATE_FORMATS` values. The three source converters return `{ output, warnings, recordCount }`; `convertRecords` returns the serialized string. The optional `biberDateFormat` accepts `full` (the default) or `year` and affects only the Biber publication `date`. Syntax warnings are plain strings; tag and converter-generated warnings (such as `warningUnknownTag`) are `{ key, params }` objects that `src/app.js` resolves through the i18n catalog before rendering.

`src/app.js` is the only module that accesses browser APIs. It loads `config/site.config.js` when present and otherwise falls back to `config/site.config.example.js` with a localized warning. It calls the pure converter, renders status and warnings with `textContent`, and never persists reference text. The small `server.mjs` process has no conversion logic.

## Shared record model and RIS mappings

The RIS parser deliberately retains fields as an ordered list instead of collapsing them into an object. This preserves repeated `AU`, `A2`, `KW`, and `N1` tags and lets the converter choose aliases without losing information.

Primary aliases are:

| Meaning | RIS tags |
| --- | --- |
| Record type | `TY` |
| Authors | `AU`, `A1` |
| Editors | `A2`, `ED` |
| Title | `TI`, `T1` |
| Journal/container | `JF`, `JO`, `T2` |
| Book title | `T2`, `BT`, `CT` |
| Publication date | `PY`, `Y1`, `DA` |
| Access date | `Y2` |
| Volume / issue | `VO`, `VL` / `IS` |
| Pages | `SP`, `EP` |
| Publisher / institution | `PB` |
| Place | `PP`, `CY` |
| DOI / URL | `DO` / `UR` |
| ISBN / ISSN | `SN` |
| Abstract | `AB`, `N2` |
| Keywords | repeated `KW` |
| Language | `LA` |
| Edition / series | `ET` / `T3`, `SE` |
| Notes | repeated `N1`, `DB`, `DP`, `OP`, `RN`, `RP` |
| Thesis/report type | `M3` |

Biblatex-only fields (Biber output): `ST` → `shorttitle`, `TT` → `translatedtitle`, `J1`/`J2`/`JA` → `shortjournal`, `NP` → `pagetotal`.

DOI values have `https://doi.org/`, `https://dx.doi.org/`, `http://doi.org/`, and `http://dx.doi.org/` prefixes stripped (case-insensitive) before output.

### NBIB normalization

NBIB fields are normalized before the shared BibTeX/biblatex mapping runs:

| NBIB tags | Shared model and behavior |
| --- | --- |
| `FAU`, `AU` | `AU`; full `FAU` names are preferred, with abbreviated `AU` names as fallback |
| `TI`, `TT` | `TI`, `TT` |
| `JT`, `TA` | `JF`, `J1` (the latter becomes `shortjournal` for Biber) |
| `DP`, `DEP` | `PY`; month names such as `2008 Oct 15` are normalized to `2008/10/15` |
| `VI`, `IP` | `VO`, `IS` |
| `PG` | `SP` and optional `EP`; compressed numeric ranges such as `436-44` become `436--444` |
| `AID`, `LID` | `DO` when a value ends in `[doi]`; other identifier types are not guessed |
| `IS` | `SN`; linking ISSN is preferred, then print, electronic, and the first value |
| `AB`, `OT`, `LA`, `PL` | `AB`, repeated `KW`, `LA`, `PP` |
| `PMID`, `PMC`, `PT` | `N1` notes for the identifiers and publication types |

The following recognized but unmapped tags produce `infoSkippedTag`: `AD`, `AUID`, `BTI`, `CN`, `COIS`, `ED`, `FIR`, `GR`, `IR`, `ISBN`, `MH`, `NM`, `PA`, `PS`, `PUBN`, `RN`, and `SI`. Administrative or redundant tags (`OWN`, `STAT`, `DCOM`, `LR`, `JID`, `SB`, `OTO`, `EDAT`, `MHDA`, `PMCR`, `CRDT`, `PHST`, `PST`, and `SO`) are ignored without a warning. Other tags produce `warningUnknownTag`.

### Deliberately unmapped RIS tags

The following well-known RIS tags are recognized but intentionally not mapped to BibTeX/biblatex fields. For each distinct skipped tag, the converter emits an `infoSkippedTag` info message (distinct from the `warningUnknownTag` warning sent for truly unknown tags):

| Tags | Reason |
| --- | --- |
| `A3`, `A4`, `TA` | No standard BibTeX/biblatex field for tertiary, subsidiary, or translated authors |
| `AN`, `CN`, `ID`, `LB` | Internal identifiers (accession number, call number, reference ID, label) with no bibligraphy field equivalent; citation keys are generated independently |
| `AD`, `AV` | Author address and archive location lack a clean BibTeX mapping |
| `B1`, `B2` | Base volume/issue are rare and ambiguous |
| `CA`, `CP` | Caption and content fields have no standard equivalent |
| `M1`, `M2` | Miscellaneous number fields are too ambiguous to map reliably |
| `RI` | Reviewed item has no standard BibTeX field |
| `L1`–`L4`, `LK` | File attachments and links are intentionally not converted into URLs or local-file disclosures (privacy/security) |
| `C1`–`C8`, `U1`–`U5` | Custom and user-definable fields have no predictable semantics |

Unknown tags (not in either the mapped or skipped set) are retained by the parser but are not emitted as nonstandard bibliography fields. This keeps output predictable across BibTeX styles. The converter returns a localized `warningUnknownTag` warning for each distinct unknown tag and an `infoSkippedTag` info message for each distinct deliberately skipped tag, both identified by record index and tag name. These messages are rendered inline below the editors alongside parser warnings, never as modal popups.

### Additional warnings

Beyond tag warnings, the converter emits:

| Warning key | Trigger |
| --- | --- |
| `warningDuplicateRecord` | Two records share the same first author, title, and year (case-insensitive) |
| `warningInvalidDoi` | A `DO` value does not match `10.\d{4,9}/...` after prefix stripping |
| `warningInvalidUrl` | A `UR` value does not start with `http://` or `https://` |

### Entry types

| RIS `TY` | BibTeX | biblatex/Biber |
| --- | --- | --- |
| `JOUR`, `ABST`, `NEWS`, `MGZN` | `article` | `article` |
| `BOOK` | `book` | `book` |
| `PAMP` | `booklet` | `book` |
| `CHAP` | `inbook` | `incollection` |
| `CONF`, `CPAPER`, `INPR` | `inproceedings` | `inproceedings` |
| `THES` | `phdthesis` | `thesis` |
| `RPRT` | `techreport` | `report` |
| `UNPB` | `unpublished` | `unpublished` |
| `ELEC`, `WEB`, `ONLINE`, `ICOMM`, `BLOG` | `misc` | `online` |
| `PAT` | `misc` | `patent` |
| `STAND` | `manual` | `manual` |
| `CASE`, `STAT` | `misc` | `legislation` |
| `GEN`, `SOUND`, `MAP`, `VIDEO` | `misc` | `misc` |
| Other values | `misc` | `misc` |

For journal records, `SN` becomes `issn`; for other records it becomes `isbn`. Page ranges use the BibTeX/biblatex `--` convention. Dates accept a four-digit year with optional `/`, `-`, or `.` separated month and day. BibTeX receives the year; biblatex receives the normalized `date` and optional `urldate`. Biber publication dates can be emitted as `full` (the default) or `year` through `biberDateFormat`; year-only mode falls back to the original value if no four-digit year can be parsed. The access-date `urldate` always retains its full normalized precision.

### Names, keys, and escaping

Names already containing commas are normalized as `Family, Given`; names without commas are interpreted as `Given ... Family` and rearranged. Multiple people are joined with ` and `. This is a convention-based conversion, so corporate authors or unusually structured names may need review in the output.

Citation keys combine the first author's normalized family name, capitalized, and the year (or `nd`), following the `LastnameYear` format. Diacritics are folded and punctuation removed. Collisions receive `-2`, `-3`, and so on. Keys are deterministic for the same ordered input.

Values are emitted as braced fields. Backslashes, braces, `&`, `%`, `$`, `#`, `_`, `~`, and `^` are escaped for plain-text RIS and NBIB input. Existing TeX markup is not executed or interpreted; users should review output containing pre-existing LaTeX commands.

## UI and internationalization

The UI contains one input textarea and one output textarea. Radio inputs form the output-format switch and, for Biber output, the publication-date precision switch. Conversion runs on demand, after input changes, and when either switch changes. Copy uses the asynchronous Clipboard API with a local selection fallback; download creates a local `Blob` and object URL.

The input panel supports file loading via an "Upload .ris/.nbib" button (native file picker) and drag-and-drop onto the textarea. Files are validated before reading: a 10 MB size cap, an extension/MIME allowlist for text formats, and a null-byte check on content reject binary files. Accepted files are read with the File API entirely in browser memory; file contents are never persisted or transmitted.

The theme is represented by `data-theme` on the root element. CSS variables provide light and dark palettes, while a media query supplies the initial system preference. The language selector uses local catalogs and `src/i18n.js`; all visible strings have a translation key. Preference storage is limited to language, theme, and format. Biber date precision is session-only and starts from `defaultBiberDateFormat` in the site configuration, falling back to `full` when that setting is absent or invalid.

Privacy policy and legal notice are local configurable text in `config/site.config.js`, rendered in a native dialog. Empty legal text hides the legal-notice button. No remote legal documents are fetched. Operator edits to `config/site.config.js` are configuration data, not program modifications under AGPL-3.0-or-later; the copyleft obligations apply to the application source, not to deployment-specific configuration values.

## Local server and security boundaries

`server.mjs` uses only Node built-ins and binds explicitly to `127.0.0.1`; it must not be changed to listen on a public interface. It supports `GET` and `HEAD`, resolves paths inside the repository, rejects hidden path components and traversal, and sends a restrictive Content Security Policy with `connect-src 'none'`.

The HTML also declares the CSP so compliant static hosts receive the same baseline. All application assets are relative local URLs. The source-code hyperlink is navigated only when a user chooses it; it is not an application dependency.

## Verification

`npm test` runs RIS/NBIB parser, automatic-detection, converter, citation-key, escaping, type-mapping, and catalog consistency tests with `node:test`. `npm run check` parses every JavaScript entry point with `node --check`. A local smoke test should additionally request `/`, a module, and a missing path from the loopback server and verify the expected status and content type.
