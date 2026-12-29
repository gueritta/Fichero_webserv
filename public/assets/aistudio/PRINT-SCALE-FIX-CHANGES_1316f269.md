# Fichero Studio — changes since last AI Studio commit

- **Baseline (AI Studio) commit:** `ced9d51` — `feat(ble): add BT Wire terminal, command constructor, and read/write protocol subsets`
- **Working tree (this session, uncommitted):** 3 files changed, +49 / −17
- **Workspace:** `repo-compare/ws_new` (synced clone of `gueritta/Fichero_webserv`)
- **Date:** 2026-12-29

## Purpose

Fix the "57 mm ruler printed at ~19 mm" (~3× too small) scale bug, plus two
follow-up issues found while testing (job status stuck at "Printing", and a
credit-starved print stalling indefinitely). All changes are **frontend TypeScript
only** — no `.kt`/dex changes, and no signing key/token is touched.

---

## 1. `src/types/studio.ts` — correct the head dot pitch (+7 / −2)

**What changed**

```ts
// BEFORE
export const MAX_WIDTH_MM = 210;
export const MAX_WIDTH_DOTS = 1648;
export const DOTS_PER_MM = MAX_WIDTH_DOTS / MAX_WIDTH_MM; // ~7.85 dots/mm

// AFTER
export const MAX_WIDTH_MM = 210;
export const DOTS_PER_MM = 203 / 25.4; // 7.9921… dots/mm (true 203 dpi head)
export const MAX_WIDTH_DOTS = Math.round(MAX_WIDTH_MM * DOTS_PER_MM); // 210 mm → 1678 dots
export const PRINT_SCALE_TEST = 1.0; // temporary probe multiplier (see note)
```

**Where:** the shared constants block at the top of `studio.ts`.

**Why:** `DOTS_PER_MM` was derived from a stale `1648`-dot fixture divided by a
`210` mm head width, which described neither the 57 mm roll nor the real 203 dpi
FICHERO_6181 head. `203 / 25.4 = 7.9921` is the correct hardware dot pitch.
`PRINT_SCALE_TEST` is a **temporary** multiplier left at `1.0` (no-op); it exists
only so we could probe a ±3 mm offset empirically. It should be **removed before
commit** (see "Audit list" below).

---

## 2. `src/utils/printExport.ts` — print at native 203 dpi, not export 600 dpi (+17 / −6)

**What changed**

In `sendPrintToBridgeOrQueue` (the physical print path), the three render sites
switched from `computePdfScaleFactor(scene.label.w, scene.label.h, exportDpi)`
to the hardware-native raster:

| Site | Before | After |
|---|---|---|
| Split print | `targetDpi: exportDpi` (600) | `targetDpi: round(DOTS_PER_MM*25.4*PRINT_SCALE_TEST)` (203) |
| Multi-copy print | `scaleFactor: printRes.scaleFactor` (≈2.955) | `scaleFactor: PRINT_SCALE_TEST` (1.0) |
| Single print | `scaleFactor: printRes.scaleFactor` (≈2.955) | `scaleFactor: PRINT_SCALE_TEST` (1.0) |
| Reported DPI | `printRes.effectiveDpi` (600) | `round(DOTS_PER_MM*25.4*PRINT_SCALE_TEST)` (203) |

Also added `DOTS_PER_MM` + `PRINT_SCALE_TEST` to the import from `../types/studio`.

**Why (the actual root cause):** `exportDpi` defaults to **600 dpi** (meant for PDF/PNG
export quality). The physical print was reusing that value, so the raster was drawn
at 600 dpi worth of dots and the 203-dpi head crammed them onto 57 mm — shrinking
everything by 600/203 ≈ 2.955× (57 mm → 19 mm), and padding the rest. Forcing
`scaleFactor = 1.0` makes the raster use `DOTS_PER_MM` as the true head dot pitch,
restoring 1:1. The PDF/PNG/GSv0 **export** paths were left at 600 dpi (correct for
them — they aren't bound to the physical head).

**Follow-up fix (same file):** the successful-send completion block was re-marking
the job `'printing'` and never finishing it:

```ts
// BEFORE
onUpdateJobStatus(activeJob.id, 'printing', { ... });   // stuck forever

// AFTER
onUpdateJobStatus(activeJob.id, 'sent', { ..., finishedAt: Date.now() });
```

**Why:** `usePrinterAndQueue.ts` derives `printInProgress`/`hasActiveJob` from
`activeJob.status === 'printing'`, so the top-right button stayed red "Abort" and
"Printing"/"Live" even though the paper had printed and the printer had ACKed.

---

## 3. `src/utils/webBleTransport.ts` — make a stalled print fail fast (+22 / −9)

**What changed**

- Added `private creditStarvation = 0;`.
- `waitCredit()` now increments `creditStarvation` when a 3 s credit wait times out
  empty, and resets it when credit is granted.
- The raster write loop (`writeBytes(...)`) aborts with a clear error after
  **5 consecutive empty credit waits (~15 s)**:
  `"Printer stopped granting BLE credit — raster write aborted (head likely busy/errored)."`
- `nativeWrite()` changed from `void` to `boolean`; it now catches exceptions, treats
  a `false` return / non-empty `n.error()` as failure, and the caller throws
  `"Native BLE write failed — printer link dropped or not connected."` on failure.

**Where:** all inside `WebBleTransport` (`writeBytes`, `waitCredit`, `nativeWrite`,
and the `printPages` raster path).

**Why:** the Android WebView uses the native `window.AndroidBle` bridge (there is no
`navigator.bluetooth`), and its `write()` was fire-and-forget with no error
surfacing. When the printer stopped granting BLE credit (e.g. left in a stuck RX
state), every raster chunk serialized into a 3 s wait with **no overall deadline**,
producing an effectively-infinite "stall". These changes make the stall terminate in
~15 s with a diagnostic message instead of hanging for minutes.

---

# Audit list — yet-to-fix / unresolved

1. **`PRINT_SCALE_TEST` constant must be removed** (revert to a clean `scaleFactor: 1`
   / `sentDpi = round(DOTS_PER_MM*25.4)`) before committing. It was only a temporary
   ±3 mm probe and no longer serves a purpose at `1.0`.

2. **None of the above is committed or pushed.** The `Fichero Studio auto-build`
   workflow runs `git reset -q --hard origin/main` on its next tick — it will wipe
   all three files and reinstall a regression APK. Commit + push needed to survive.

3. **"Bleed margin guide" 0-origin shift (new, from testing):** when testing paper
   size with a generative ruler, the user "must sometimes activate and deactivate
   quickly the 'bleed margin guide'"; otherwise the ruler's `0` shifts while the part
   that overshoots on the right moves in from the left until it reaches zero. Likely
   an origin/offset bug in the bleed-margin / ruler-render path. Not yet located in
   code — needs audit.

4. **Credit-starved / native-write stall** is now *detected* (fails fast), but the
   **underlying cause** is not yet root-caused: why the printer stops granting `01 xx`
   credit (over-width raster? native `__ficheroBleNotify` not delivering ff03 credit
   frames? printer RX stuck after a failed job?). The new error message is meant to
   pinpoint this on the next occurrence.

5. **Potential head width over-flow:** a design sized to the full 210 mm head (1678 dots)
   can be pushed past that width (e.g. any future `PRINT_SCALE_TEST > 1`, or a 210 mm
   label with rounding) and the printer will reject/stall. A hard clamp to
   `MAX_WIDTH_DOTS` is advisable.

6. **Open question — true head dot count:** `203 dpi` is nominal. Wide thermal heads
   are often a round dot count (1600 / 1664 / 1680), and a few-mm constant shortfall
   on the 210 mm roll would point here. The bridge's `GET /head-widths`
   (`headWidths.default`) would give the authoritative number; not yet checked.

7. **Verify DPI selector actually controls print DPI:** the Print Review UI exposes an
   export‑DPI selector (`exportDpi`, stored via `loadExportDpi`/`saveExportDpi`, default
   600). We now force the physical print path to native 203 dpi (`scaleFactor = 1`),
   so changing the DPI in the UI **may no longer affect the actual print** (it only
   affects PDF/PNG/GSv0 export). Need to confirm whether that's the intended behavior —
   i.e. whether the UI DPI should (or should not) influence the hardware print density,
   and update the UI/labeling accordingly.
