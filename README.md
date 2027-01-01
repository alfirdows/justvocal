# JustVocal (owner only)

Not offered to the public for now. The page at https://alfirdows.github.io/justvocal/ shows "Coming soon" and opens only with the owner's code or private link (the address with `#open=` and the code).

- `_app/` the app itself. Edit it here.
- `_lock/` the lock: `gate.html` (the page that asks for the code), `sw.js` (opens the encrypted files on an unlocked device), `build.mjs` (makes everything the website serves).
- `index.html`, `sw.js`, `lock.json`, `manifest.webmanifest`, `icons/` are made by the build. Do not edit them.

## After changing the app
Run `node _lock/build.mjs <clone of alfirdows.github.io>`, then commit both repositories. The encrypted files live in that repository, in `jv/`, with a copy of the locked page in `justvocal/`. That copy is what serves the address once this repository is private.

The code and key are in `_lock/key.json`, which git ignores. It must never go into a public repository. `--new-code` replaces both.

To run the app without the lock: `python3 -m http.server` inside `_app/`.
