#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FICHERO_BASE_APK="${FICHERO_BASE_APK:-/sdcard/Download/fichero-studio-fixed.apk}"
FICHERO_OUT_APK="${FICHERO_OUT_APK:-/sdcard/Download/fichero-studio-newsrc.apk}"
FICHERO_KEY="${FICHERO_KEY:-/sdcard/Download/fichero-studio-signing/key.pem}"
FICHERO_CERT="${FICHERO_CERT:-/sdcard/Download/fichero-studio-signing/cert.der}"
FICHERO_DEX="${FICHERO_DEX:-/tmp/fichero-build/classes.dex}"
FICHERO_STATE="${FICHERO_STATE:-$REPO_ROOT/.build-assets/last-built.sha}"

SHIM_SRC="$REPO_ROOT/.build-assets/fichero-local-api.js"
BUILD_TMP="$(dirname "$FICHERO_DEX")"
CLASSES_DIR="$BUILD_TMP/classes"
DEX_OUT_DIR="$(dirname "$FICHERO_DEX")"

# 1. Move to repo root
cd "$REPO_ROOT"

# 2. Sync main with origin/main
git fetch -q origin main
git checkout -q -B main origin/main
git reset -q --hard origin/main

COMMIT_SHA="$(git rev-parse HEAD)"

# 3. Ensure dependencies
[ -d node_modules ] || npm install --legacy-peer-deps

# 4. Build frontend with relative base for file:// WebView loading
rm -rf dist && npx vite build --base ./

# 5. Copy local-api shim and inject it immediately before the module entry script
if [ ! -f "$SHIM_SRC" ]; then
  echo "ERROR: missing shim at $SHIM_SRC" >&2
  exit 1
fi
mkdir -p dist/assets
cp "$SHIM_SRC" dist/assets/fichero-local-api.js

python3 - "dist/index.html" <<'PY'
import re, sys

path = sys.argv[1]
with open(path, 'r', encoding='utf-8') as f:
    html = f.read()

shim_tag = '<script src="./assets/fichero-local-api.js"></script>\n  '
if 'fichero-local-api.js' not in html:
    pattern = re.compile(r'(<script\b[^>]*type="module"[^>]*src="\./assets/index-[^"]+\.js"[^>]*>)')
    new_html, count = pattern.subn(shim_tag + r'\1', html, count=1)
    if count != 1:
        sys.stderr.write(f'ERROR: could not find module entry script in {path}\n')
        sys.exit(1)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new_html)
PY

# 6. Locate Android SDK + optional androidx jars, compile Kotlin -> classes -> d8 -> classes.dex
find_android_jar() {
  if [ -n "${ANDROID_JAR:-}" ] && [ -f "$ANDROID_JAR" ]; then
    printf '%s\n' "$ANDROID_JAR"
    return 0
  fi
  for candidate in \
    "${ANDROID_HOME:-}/platforms/android-34/android.jar" \
    "${ANDROID_HOME:-}/platforms/android-35/android.jar" \
    "${ANDROID_HOME:-}/platforms/android-33/android.jar" \
    "${ANDROID_SDK_ROOT:-}/platforms/android-34/android.jar" \
    "${ANDROID_SDK_ROOT:-}/platforms/android-35/android.jar" \
    "${ANDROID_SDK_ROOT:-}/platforms/android-33/android.jar" \
    "/sdcard/Download/fichero-studio-signing/android.jar" \
    "/data/data/com.termux/files/usr/share/android/android.jar" \
    "/usr/lib/android-sdk/platforms/android-34/android.jar" \
    "/usr/lib/android-sdk/platforms/android-33/android.jar"; do
    if [ -n "$candidate" ] && [ -f "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}

ANDROID_JAR_PATH="$(find_android_jar)" || {
  echo "ERROR: android.jar not found. Set ANDROID_JAR or ANDROID_HOME." >&2
  exit 1
}

CP="$ANDROID_JAR_PATH"
if [ -n "${ANDROIDX_CP:-}" ]; then
  CP="$CP:$ANDROIDX_CP"
else
  for jar_dir in \
    "$REPO_ROOT/android/libs" \
    "$BUILD_TMP/libs" \
    "/data/data/com.termux/files/usr/share/android/libs"; do
    if [ -d "$jar_dir" ]; then
      for j in "$jar_dir"/*.jar; do
        [ -f "$j" ] && CP="$CP:$j"
      done
    fi
  done
fi

rm -rf "$CLASSES_DIR"
mkdir -p "$CLASSES_DIR" "$DEX_OUT_DIR"

kotlinc -cp "$CP" -d "$CLASSES_DIR" android/app/src/main/java/com/lj/ficherostudio/*.kt

CLASS_FILES=()
while IFS= read -r -d '' cf; do
  CLASS_FILES+=("$cf")
done < <(find "$CLASSES_DIR" -name '*.class' -print0)

if [ "${#CLASS_FILES[@]}" -eq 0 ]; then
  echo "ERROR: kotlinc produced no .class files" >&2
  exit 1
fi

d8 --min-api 26 --lib "$ANDROID_JAR_PATH" --output "$DEX_OUT_DIR" "${CLASS_FILES[@]}"
if [ ! -f "$DEX_OUT_DIR/classes.dex" ]; then
  echo "ERROR: d8 did not produce $DEX_OUT_DIR/classes.dex" >&2
  exit 1
fi
if [ "$DEX_OUT_DIR/classes.dex" != "$FICHERO_DEX" ]; then
  mv -f "$DEX_OUT_DIR/classes.dex" "$FICHERO_DEX"
fi

# 7. Repack and sign APK with Signature Scheme v2
mkdir -p "$(dirname "$FICHERO_OUT_APK")"
python3 -c "import sys; sys.path.insert(0,'tools/apk'); import repack_fichero; repack_fichero.main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5], sys.argv[6])" \
  "$FICHERO_BASE_APK" "dist" "$FICHERO_DEX" "$FICHERO_OUT_APK" "$FICHERO_KEY" "$FICHERO_CERT"

# 8. Verify APK Signature Scheme v2 digest and print final JSON status line
APK_SHA="$(python3 - "$FICHERO_OUT_APK" "$REPO_ROOT/tools/apk" <<'PY'
import hashlib, struct, sys

apk_path, tools_dir = sys.argv[1], sys.argv[2]
sys.path.insert(0, tools_dir)
import repack_sign as RS

with open(apk_path, 'rb') as f:
    data = f.read()

# Locate EOCD (last 22 bytes if no zip comment; scan back safely up to 65557 bytes)
eocd_off = data.rfind(b'PK\x05\x06', max(0, len(data) - 65557))
if eocd_off < 0:
    raise SystemExit('ERROR: EOCD not found in APK')
eocd = bytearray(data[eocd_off:])
cd_size = struct.unpack_from('<I', eocd, 12)[0]
cd_off = struct.unpack_from('<I', eocd, 16)[0]
cd = data[cd_off:cd_off + cd_size]

# APK Signing Block sits immediately before the central directory
if cd_off < 24 or data[cd_off - 16:cd_off] != RS.SIG_MAGIC:
    raise SystemExit('ERROR: APK Signing Block magic not found')
block_size_footer = struct.unpack_from('<Q', data, cd_off - 24)[0]
block_start = cd_off - (block_size_footer + 8)
block_size_header = struct.unpack_from('<Q', data, block_start)[0]
if block_size_header != block_size_footer:
    raise SystemExit('ERROR: APK Signing Block header/footer size mismatch')

contents = data[:block_start]

# Parse ID-value pairs inside the signing block to locate v2 (0x7109871a)
pos = block_start + 8
end = cd_off - 24
v2_val = None
while pos < end:
    pair_len = struct.unpack_from('<Q', data, pos)[0]
    pos += 8
    pair_id = struct.unpack_from('<I', data, pos)[0]
    val = data[pos + 4:pos + pair_len]
    if pair_id == 0x7109871a:
        v2_val = val
        break
    pos += pair_len

if v2_val is None:
    raise SystemExit('ERROR: APK Signature Scheme v2 block (0x7109871a) missing')

def read_lp(buf, offset):
    n = struct.unpack_from('<I', buf, offset)[0]
    return buf[offset + 4:offset + 4 + n], offset + 4 + n

signers, _ = read_lp(v2_val, 0)
signer, _ = read_lp(signers, 0)
signed_data, _ = read_lp(signer, 0)
digests_seq, _ = read_lp(signed_data, 0)
digest_entry, _ = read_lp(digests_seq, 0)
alg = struct.unpack_from('<I', digest_entry, 0)[0]
stored_digest, _ = read_lp(digest_entry, 4)

if alg != RS.ALG:
    raise SystemExit(f'ERROR: unexpected v2 digest algorithm 0x{alg:04x}')

# Recompute chunked sha256 digest with EOCD central-dir offset patched to block_start
eocd_patched = bytearray(eocd)
struct.pack_into('<I', eocd_patched, 16, block_start)
computed_digest = RS.chunked_digest([contents, cd, bytes(eocd_patched)])

if computed_digest != stored_digest:
    raise SystemExit(
        f'ERROR: v2 digest mismatch! stored={stored_digest.hex()} computed={computed_digest.hex()}'
    )

print(hashlib.sha256(data).hexdigest())
PY
)"

mkdir -p "$(dirname "$FICHERO_STATE")"
printf '%s\n' "$COMMIT_SHA" > "$FICHERO_STATE"

python3 - "$FICHERO_OUT_APK" "$APK_SHA" "$COMMIT_SHA" <<'PY'
import json, sys
print(json.dumps({"ok": True, "apk": sys.argv[1], "sha": sys.argv[2], "commit": sys.argv[3]}, separators=(",", ":")))
PY
