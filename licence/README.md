# License notices

Risbiber currently has **no third-party JavaScript dependencies**. The browser application uses native HTML, CSS, and JavaScript modules; the local server and tests use Node.js built-in modules. There is no bundled or downloaded third-party JavaScript to list.

First-party source code is licensed under GNU AGPL version 3 or, at your option, any later version. The complete license is available in the repository root as `LICENSE` and copied here as `AGPL-3.0.txt` for a single local notice directory.

## Adding a dependency

A dependency is allowed only when it strongly helps development or implements a hard requirement and its license is compatible with AGPL-3.0-or-later. Before adding one:

1. Record the package name, exact version, upstream source, and license in this directory.
2. Vendor the exact browser JavaScript distribution into the repository; do not load it from a CDN or fetch it at runtime.
3. Save the upstream license and any required copyright or patent notice as `licence/<package-name>.txt` (or a similarly clear filename).
4. Preserve upstream notices in the vendored files and document the dependency in `README.md` and `docs/architecture.md`.
5. Verify that the dependency does not introduce network requests, telemetry, remote code loading, or incompatible license obligations.

Node.js itself is a runtime tool, not a vendored JavaScript dependency. Its built-in modules do not require per-module files in this directory.
