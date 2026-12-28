# Prompt — rebuild the MISSING FEATURES of Fichero Studio (Dec-26 final state)

Paste everything below into a new session in this same workspace.

---

## Your job

The shipped APK runs the **Dec-26 final frontend**, but the readable source tree in
`build/project/` stopped at an older revision (~GitHub `b24e151`, 14:25). Twelve files
are **STALE** relative to the final, and a set of UI features exists **only inside the
minified bundle** `index-Cfpt6vHE.js` + `index-Y0Cvq_Pb.css`.

Your job: **re-author (re-implement) those missing features in the readable source**,
so a fresh `vite build` produces a frontend that behaves like the shipped bundle.

This is *re-authoring from observed behaviour*, not byte-exact recovery. The final
`.tsx` / `.css` sources are gone (no sourcemap in the APK; chat slices are mixed-state
and unreliable — see the warning below). Treat the bundle as the specification.

## Ground truth on disk (verify, don't guess)

| what | path |
|---|---|
| shipped APK (do NOT touch) | `/sdcard/Download/fichero-studio-fixed.apk`  sha256 `75536a5a…` |
| final minified bundle | `build/www/assets/index-Cfpt6vHE.js` (963,037 B, sha `9137fa5e…`) |
| final minified CSS | `build/www/assets/index-Y0Cvq_Pb.css` (44,550 B, sha `d24197b4…`) |
| the www that actually ships | `build/www-final-catalogue/` (= final bundle + catalogue shim) |
| editable source tree (STALE) | `build/project/`  (also `recovered/github-b24e151/src/`) |
| repo clone (main `a1c2822`) | `build/ghclone2/` |
| final copies of recovered files | `recovered/final/` |
| chat-slice reconstruction (unreliable) | `build/reconstructed/` |
| toolchain | `node` + `build/project/node_modules`, `kotlinc /tmp/kotlinc/kotlinc/bin/kotlinc`, `android.jar /tmp/plat36/android-36/android.jar`, `d8`/`apksigner` in `/tmp/bt36/android-16/lib/` |
| signing key | `.signing/` (+3 backups, see `SIGNING-KEY-LOCATION.md`) |

Build command: `cd build/project && npx vite build --base ./` — **`--base ./` is mandatory**
(file:// origin in the WebView; absolute `/assets/...` paths 404).

## The 12 STALE files (repo size → final size)

```
server.ts                         23677 → 30670
src/App.tsx                       96743 → 105711
src/engine/thermalEngine.ts       40076 → 40654   (nearly identical in size)
src/index.css                      3486 →  9996   (the whole new toolbar design lives here)
src/components/InspectorPanel.tsx 60633 → 61119
src/components/LabelStage.tsx     54075 → 52674
src/components/SheetSetupPanel.tsx  15324 → 16833
src/components/TopPanel.tsx       24764 → 24776
src/components/BottomPanel.tsx     5525 →  5519
vite.config.ts                     1776 → 1883
package.json                       1004 → 1174
.gitignore                           80 → 193
```

Already at final (no work): `webBleTransport.ts`, `printerClient.ts`, `storage.ts`,
`transport.ts`, `types/studio.ts`, `PrintReviewModal.tsx`, `CataloguePanel.tsx`,
`markdownCanvas.ts`, `sampleAssets.ts`, `markdown/*`, the 7 Kotlin files + AndroidManifest.

Never recovered at all: `MarkdownStylePanel.tsx` (21,305 B — never appeared in chat;
re-author it from its usage in the bundle).

## The missing FEATURES to rebuild

Enumerated by diffing the final bundle against a build of `build/project/`.
Each item is a behaviour present in the final bundle and absent from the source.

### 1. The new top toolbar design (the `fs-topbar` system)

The final toolbar is a **different design**, not a tweak. CSS classes present in
both bundles' CSS and JS: `fs-topbar`, `fs-row-diag`, `fs-tool`, `fs-pill`,
`fs-battery-*`. `src/index.css` in the repo has none of these (3,486 B vs 9,996 B
final) — the styles must be written from scratch, then markup + behaviour
re-implemented.

**Important on names:** the toolbar labels are HTML `title=` (tooltip) attributes,
not `aria-label`s. `aria-label` exists only on **groups** — `aria-label="Undo and
redo"`, `aria-label="Canvas zoom controls"`, `aria-label="Barre supérieure Fichero
Studio"`, `aria-label="Inspector and Layers Panel"`.

Verified `title=` values in the bundle (acceptance checklist):

```
Network — connection settings
Battery — printer telemetry
Terminal — open the device panel
Queue
Close the device panel
Sheet Setup & Presets
Add Element
Vendor catalogue (templates / fonts / stickers)
Copy selected element (⌘C)
Paste from clipboard (⌘V)
Toggle 5 mm grid / guides
Lock element drag
Calques — toggle the Layers panel
Zoom out (⌘+wheel)
Undo (⌘Z)
Redo (⇧⌘Z)
```

Verified `aria-label` values in the bundle:

```
Barre supérieure Fichero Studio
Calques
Canvas zoom controls
Close Add menu
Close Sheet Setup
Close Snippets
Close panel
Close top panel
Collapse inspector
Collapse panel
Collapse top panel
Device Panel
Fermer
Fit to screen
Fit to view
Inspector and Layers Panel
Print
Redo
Sheet Setup & Presets
Snippets & Clipboard
Undo
Undo and redo
Vendor catalogue
Zoom in
Zoom out
```

The markup pattern (recovered verbatim, use it as the shape to reproduce):

```jsx
<button type="button" className="fs-pill" title="Network — connection settings"
        onClick={() => setSettingsOpen(true)}>
  <Icon className="w-[14px] h-[14px]" />
  <span>Net</span>
</button>
```

and for a toggle tool:

```jsx
<button type="button" title="Toggle 5 mm grid / guides" onClick={() => toggleGrid()}
        className={`fs-tool ${gridOn ? 'is-active' : ''}`}>
  <Icon className="w-[14px] h-[14px]" />
</button>
```

### 2. Status pills: `Fichero ON` / `Net` / `Bat` / `Term`

Final-only strings: `Fichero ON` (shown when connected, else just `Fichero`),
`Net`, `Bat`, `Term`; plus `Fermer` / `Close the device panel`.
Connection state drives a dot colour: green `#22c55e` when connected,
amber/red when error, grey `#6b7280` otherwise, with `animate-pulse` for the
pending states.

### 3. Zoom / fit-to-view controls

Final-only strings: `Fit to view`, `Fit to screen`, `Fit locked to view space`,
`Fit lock released`, `Canvas zoom controls`, `Zoom out (⌘+wheel)`, `Zoom in`,
`Zoom out`.

- a zoom cluster whose group has `aria-label="Canvas zoom controls"`,
- zoom step ×1.25 (`zoom * 1.25`, `zoom / 1.25`), disabled at bounds,
- a **lockable fit**: locking keeps it from re-fitting on resize; `Fit lock
  released` is the transient toast on unlock,
- `⌘+wheel` zoom on the canvas.

### 4. Undo / redo

`aria-label="Undo and redo"` group, with `title="Undo (⌘Z)"` /
`title="Redo (⇧⌘Z)"`; Undo is `disabled` when the undo stack has ≤1 entry.

### 5. Layers panel ("Calques")

Toggle with `title="Calques — toggle the Layers panel"`, panel `aria-label="Calques"`.
Note the French label.

### 6. Grid / guides / drag-lock

`Toggle 5 mm grid / guides` (5 mm spacing, toggled state styled `is-active`),
and `Lock element drag` — which also pushes a toast: `Drag locked` / `Drag
unlocked`.

### 7. Printer head width from the bridge

`Head width` and `Head width (from the printer bridge)` — the head-width control
now reads its value from the printer bridge instead of a static default.

### 8. Catalogue insert error handling

`Catalogue insert failed`, `Catalogue item has no preview art` — two failure
toasts on the catalogue (templates/fonts/stickers) insert path.

### 9. `Abort`

Present 10× in the bundle — a cancel action on in-flight operations (print/
transfer/catalogue fetch). Find the call sites before placing it.

### 10. Wiring in the other STALE files

`TopPanel.tsx` (where the toolbar lives), `BottomPanel.tsx`, `SheetSetupPanel.tsx`,
`InspectorPanel.tsx`, `LabelStage.tsx`, `thermalEngine.ts`, `App.tsx`.
`server.ts` needs the final's `/api/proxy` route (absent upstream) and the
catalogue routes; the inherited proxy gate is `url.includes('luckjingle.com')`
(weak allowlist-style check — keep or tighten, but note it).

## How to extract the spec from the bundle

```bash
cd build/www/assets && python3 - <<'EOF'
import re
s = open('index-Cfpt6vHE.js', encoding='utf8', errors='ignore').read()
for needle in ["Fichero ON", "Fit to view", "Head width",
               "Catalogue insert failed", "Calques", "Abort",
               "Undo and redo", "Canvas zoom controls"]:
    for m in re.finditer(re.escape(needle), s):
        print(needle, '->', s[max(0, m.start()-300):m.start()+300].replace('\n', ' ')[:600])
EOF
```

The bundle is one minified ES module. Use `acorn` (already in
`build/project/node_modules`) to walk it, or a pretty-printer. The
`` `...` `` template strings hold the labels; `title:` and `aria-label` keys are
the anchors.

## ⚠️ Do NOT do this

- **Do NOT** trust `build/reconstructed/` chat slices as final source. They are
  mixed-version (532 conflict lines; the newest slices are the intermediate
  `fs-status-pack` design, not the final `fs-topbar` one). Measured: only
  257/2040 lines of `App.tsx` match GitHub exactly. At most a hint for a symbol
  name, never as content.
- **Do NOT** overwrite `build/www/` or `build/www-final-catalogue/` — that is the
  reference bundle.
- **Do NOT** touch `/sdcard/Download/fichero-studio-fixed.apk` unless the user asks
  (sha256 `75536a5a…` must stay).
- **Do NOT** commit any token, the signing key, or `build/` (excluded by
  `.operit/sync.json`).
- **Do NOT** call a WebView method from `shouldInterceptRequest` — it runs on
  `ThreadPoolForeg`; the code uses a `@Volatile isFileOrigin` flag for that reason.

## Verification (must all pass before you call it done)

1. `npx vite build --base ./` succeeds.
2. By string search on the new bundle, confirm every `title=` and `aria-label`
   in §1 is present, plus all final-only strings in §2–§9.
3. Repack the APK and run it on the phone (see `build/BUILD-NOTES.md` for
   `repack_fichero.main(base, www, dex, out, key, cert)` — six args; the `__main__`
   block only passes four):
   - toolbar matches the Dec-26 look (take a screenshot of the shipped APK FIRST
     so you have a reference),
   - zoom / fit / fit-lock, undo/redo, grid toggle, drag lock, calques all work,
   - catalogue insert failure paths show the right toasts,
   - head width comes from the bridge.
4. `apksigner verify --verbose` passes (new RSA-2048 key → fresh-install app).
5. Commit the re-authored **source only** (no bundles, no APK) and push to
   `gueritta/fichero-webserver` `/main` with the PAT in `/tmp/valid_token.txt`
   (never write the token into `.git/config`; wipe it after).

## Where the repo currently stands

`gueritta/fichero-webserver` @ `a1c2822`:
- `src/` = stale readable source (the same 12 files above),
- `android/app/src/main/assets/www/` = the **final minified bundle** as an asset
  (`index-Cfpt6vHE.js`, `index-Y0Cvq_Pb.css`, `index.html`, shim, aistudio md),
- Android shell sources + `tools/apk/{repack_fichero,repack_sign}.py`.

So the repo already *ships* the final frontend; what is missing is its **readable
source**. That is exactly this task.

Read first: `FICHERO-STUDIO-STATE.md`, `build/REBUILD-MISSING-ITEMS.md`,
`build/BUILD-NOTES.md`, `build/EDITABLE-PROJECT-STATUS.md`.
