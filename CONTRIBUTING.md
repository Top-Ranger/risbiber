# Contributing to risbiber

Thank you for improving risbiber. These rules apply to every contributor and every change, including small fixes.

## Project rules

1. **Keep conversion client-only.** Do not add a conversion endpoint, remote API, analytics, telemetry, remote logging, or upload behavior. RIS/NBIB input and output must remain in browser memory unless the user explicitly downloads or copies them.
2. **Preserve privacy.** Never persist RIS/NBIB input or generated references in local storage, cookies, URLs, or logs. Preference storage is limited to language, theme, and output format. Do not weaken the CSP or add remote requests without a separate privacy review.
3. **Keep the local server loopback-only.** `server.mjs` must bind to `127.0.0.1`. Do not add public listeners, tunnels, reverse proxies, or instructions that expose the sandbox or a development server publicly.
4. **Use local assets.** Do not add CDN scripts, remote fonts, remote styles, or runtime dependency downloads. The application must work with the network unavailable after its local files have been served.
5. **Be selective about dependencies.** Add JavaScript only when it substantially helps development or implements a hard requirement. It must be compatible with AGPL-3.0-or-later. Prefer native browser and Node built-ins. Vendor every browser JavaScript dependency into the repository and place its license and notice in `licence/`; update `licence/README.md`, the package metadata, and the architecture document.
6. **Preserve the AGPL license.** Do not remove or replace `LICENSE`. Contributions are accepted under the project's AGPL-3.0-or-later terms. Do not add proprietary or incompatible license terms.
7. **Keep the UI simple and accessible.** Retain the one-input/one-output workflow. Use semantic HTML, associated labels, keyboard-operable controls, visible focus states, sufficient contrast, and status announcements. Check both themes and narrow screens.
8. **Keep languages complete.** Add or update every configured catalog when changing a visible string. Do not hardcode a new user-facing string only in `app.js` or HTML. Test catalog key consistency.
9. **Keep configuration operator-friendly.** Site-specific privacy and legal text belongs in `config/site.config.js`, copied from `config/site.config.example.js`, not in converter logic. Do not invent an operator's legal identity or contact details. Configuration changes are not program modifications under the AGPL; see the README "License" section.
10. **Make focused changes.** Follow the existing module boundaries and style. Do not reformat unrelated files, add generated artifacts, or change unrelated behavior.
11. **Keep the input-format scope explicit.** RIS and NBIB are the only supported input formats for now. Do not add another format without explicit project approval. Preserve automatic detection, multiple records of one format per text field, and localized rejection of mixed input; do not add a format selector.

## Engineering expectations

- Keep `src/input-parser.js`, `src/ris-parser.js`, `src/nbib-parser.js`, and `src/converter.js` pure: no DOM, network, filesystem, or Node-specific APIs. This allows the same code to run in browsers and unit tests.
- Preserve repeated RIS and NBIB fields and warn about malformed or incomplete records instead of silently losing data.
- Add regression tests for every parser, mapping, citation-key, escaping, or localization bug fix. Use `node:test` and `node:assert/strict`; do not introduce a test framework solely for new tests.
- Test both output formats when changing a shared mapping. Document new RIS/NBIB tags or entry types in `docs/architecture.md`.
- Do not hand-edit generated files or commit `node_modules`, logs, coverage output, or other local artifacts.
- Review the final diff for secrets, unrelated changes, and accidental network or storage behavior before committing.

## Verification before a pull request

Run from the repository root:

```sh
npm test
npm run check
```

For UI changes, also run `npm start`, open the loopback page, and check:

- BibTeX and biblatex/Biber switching.
- Multiple records and malformed-input warnings.
- Copy and download behavior.
- English and German labels.
- Light and dark themes, keyboard navigation, and a narrow viewport.
- Privacy and legal dialogs with configured and empty text.

Describe the checks actually run in the pull request. If a check cannot run, state the exact command and reason rather than claiming it passed.
