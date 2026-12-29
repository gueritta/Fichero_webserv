# Borderless / full-width print — everything you need to know

> FICHERO_6181 · 1-bit direct-thermal · 203 dpi · head = **1648 dots = 216 mm**

## TL;DR

- There is **no margin register and no "borderless" command** on the 6181 (no reply to
  width-set `10 FF 15`, mode `10 FF 30 27 nn`, or the framed `FC FF` family).
- Width is decided **entirely client-side** by the `GS v 0` raster header (`wBytes`).
- **Full width = 1648 dots (206 bytes/row, 216 mm).** To print borderless, render your bitmap
  at exactly **1648 dots wide** and do not pad/inset the edges.
- ❗ **Never send a raster wider than 1648 dots.** 1678 dots (210 B/row) makes the 6181 refuse
  credit and **lock up** (dead button/lid/USB, no BLE) until it self-recovers (~40 min).

## The one number that matters

| | dots | bytes/row | mm @ 203 dpi |
|---|---|---|---|
| **Correct (USE THIS)** | **1648** | **206** | **216** |
| Wrong (bricks printer) | 1678 | 210 | 210 |
| Wrong (too narrow) | 1616 | 202 | 210 @ 200 dpi |

`203 dpi` = `203 / 25.4 ≈ 7.992` dots/mm. 1648 ÷ 7.992 ≈ 206.2 mm (the real 216 mm head uses
slightly different pitch). The Studio bug was computing `210 mm × 203/25.4 ≈ 1678` — that
figure comes from a wrong width assumption and is what bricks the printer.

## Print job choreography (hardware-verified)

Send these over BLE, in order:

| # | Command | Hex | Purpose |
|---|---|---|---|
| 1 | Wakeup | `00` × 12 | wake the head |
| 2 | Enable | `10 FF FE 01` | enter print mode (AiYin/Fichero6181 pair) |
| 3 | Paper type | `10 FF 10 03 01` | select media (1 = label) |
| 4 | *(optional)* density | `10 FF 10 00 <d>` | burn level 0–5 |
| 5 | **Raster** | `1D 76 30 00 wL wH hL hH <bitmap>` | GS v 0 bit-image, **w = 206 bytes (1648 dots)** |
| 6 | Feed | `1B 4A 50` | ESC J 80 (advance to gap) |
| 7 | Stop | `10 FF FE 45` | end job → expect `AA` / `OK` ack |

## GS v 0 raster block

```
1D 76 30 00  wL wH  hL hH  <wBytes × height bytes of 1bpp bitmap>
```

- `wL wH` = little-endian **byte** width. For 1648 dots: `wBytes = 206` → `CE 00`.
  (⚠️ 1648 dots is **not** `68 06` — that's 1640. `70 06` = 1800 is also wrong for this head.)
- `hL hH` = little-endian height in **rows**.
- Bitmap is **MSB-first, 1 = black**, `wBytes × height` bytes, no header, no padding.
- Credit-gated streaming: split into ≤180-byte chunks, write-with-response, wait for credit on FF03.

## Transport

| Item | Value |
|---|---|
| Service | `0000ff00-0000-1000-8000-00805f9b34fb` |
| Write | `ff02` |
| Replies / ack | `ff01` (tolerate interleaved `FB xx` frames) |
| Credit / MTU | `ff03` (`01 nn` = +credit, `02 lo hi` = MTU) |
| Device | `FICHERO_6181_BLE` @ `AA4BF518-17EA-96E0-116C-9287F8B73C91` |

Stop-ack success = frame starting `0xAA` or ASCII `OK`; an `FF`-headed frame is an **error**.

## Rules for borderless output

1. Render the source (image / text / label) to a bitmap **exactly 1648 dots wide** — do not
   letterbox or add side margins.
2. Set `wBytes = 206` (`CE 00`) in the `GS v 0` header.
3. Clamp defensively in code: `widthDots ≤ 1648`, else refuse (mirror `MAX_SAFE_DOTS` in
   `probe_width_ink.py`).
4. Keep print height minimal for test runs (`--rows 16` ≈ 2 mm stripe).

## Physical verification (one stripe, minimal paper)

```bash
~/fichero-venv/bin/python probe_width_ink.py --widths 1648 --rows 16
```

A 1648-dot stripe should print an `OK` ack and physically measure **~206 mm** of ink across
the paper, edge to edge. `1678` must **not** be passed — the script already refuses it (exit 3).

## Where this comes from

- `PRINTER-COMMAND-DICTIONARY.md` — full command dictionary (+ errata).
- `FINDINGS-2026-12-29.md` — live probe results, width settlement, lockup incident + recovery.
- `PRINT-SCALE-FIX.md` / `PRINT-SCALE-FIX-CHANGES.md` — the 1678→1648 correction trail.
- `fichero-protocol-re/` — the RE repo (PROTOCOL-6181.md, OPEN-QUESTIONS.md, ble-web/, tools/).
