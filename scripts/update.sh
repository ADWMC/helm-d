#!/usr/bin/env bash
# scripts/update.sh -- self-update the installed helm-d bundle.
# Compares the profile's installed version against the latest GitHub release;
# if newer, downloads the prebuilt tarball and reinstalls into the profile.
#
# Usage:
#   ./scripts/update.sh                    # update profile "web" if newer exists
#   PROFILE=headless ./scripts/update.sh
#   ./scripts/update.sh --check            # print versions, change nothing
#   ./scripts/update.sh --force            # reinstall even when versions match

set -euo pipefail

PROFILE="${PROFILE:-web}"
[[ "$PROFILE" =~ ^[A-Za-z0-9_-]+$ ]] || { echo 'invalid PROFILE'; exit 2; }
CHECK=0; FORCE=0; DOWN=0
for arg in "$@"; do
  case "$arg" in
    --check) CHECK=1 ;;
    --force) FORCE=1 ;;
    --allow-downgrade) DOWN=1 ;;
    *) echo "unknown arg: $arg"; exit 2 ;;
  esac
done

REPO="ADWMC/helm-d"
DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
PKG="$DSH_HOME/profiles/$PROFILE/node_modules/@adwmc/helm-d/package.json"

installed=""
native_path() { if command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s\n' "$1"; fi; }
[ -f "$PKG" ] && installed=$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).version)' "$(native_path "$PKG")" 2>/dev/null || true)

# Uninstall everything @helm-d/* except the unified helmd bundle:
# strips stale dependency entries AND deletes their node_modules dirs.
remove_legacy_bundles() {
  prof="$DSH_HOME/profiles/$PROFILE"
  pkgf="$prof/package.json"
  if [ -f "$pkgf" ] && command -v node >/dev/null 2>&1; then
    out=$(node -e '
const fs=require("fs");
const p=process.argv[1];
const pkg=JSON.parse(fs.readFileSync(p,"utf8"));
let changed=false;
for(const sec of ["dependencies","devDependencies","optionalDependencies"]){const m=pkg[sec];if(!m||typeof m!=="object")continue;for(const k of Object.keys(m)){if(k.startsWith("@dsh-security/")){delete m[k];changed=true;}}}
if(changed)fs.writeFileSync(p,JSON.stringify(pkg,null,2)+"\n");
console.log(changed?"deps-stripped":"deps-clean");
' "$(native_path "$pkgf")" 2>/dev/null || true)
    echo "  [deps] ${out:-skipped}"
  fi
  secdir="$prof/node_modules/@dsh-security"
  if [ -d "$secdir" ]; then
    for d in "$secdir"/*/; do
      b=$(basename "$d")
      rm -rf "$d"; echo "  [removed] $b"
    done
  fi
}

AUTH=()
[ -n "${GH_TOKEN:-${GITHUB_TOKEN:-}}" ] && AUTH=(-H "Authorization: Bearer ${GH_TOKEN:-$GITHUB_TOKEN}")
release=$(curl -fsSL -H "User-Agent: helmd-updater" "${AUTH[@]}" \
  "https://api.github.com/repos/$REPO/releases/latest")
latest_tag=$(printf '%s' "$release" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>console.log(JSON.parse(d).tag_name||""))')
latest="${latest_tag#v}"

echo "installed : ${installed:-not installed}"
echo "latest    : $latest ($latest_tag)"

[ "$CHECK" = "1" ] && exit 0

newer=false
if [ -z "$installed" ]; then newer=true
else
  newer=$(printf '%s\n%s\n' "$installed" "$latest" | sort -V | tail -n1)
  [ "$newer" != "$installed" ] && newer=true || newer=false
fi

if [ "$newer" != "true" ] && [ "$FORCE" != "1" ]; then
  echo "[OK] already up to date."
  exit 0
fi

# never silently downgrade: a local/dev build can be newer than the last release
if [ -n "$installed" ] && [ "$DOWN" != "1" ]; then
  older=$(printf '%s\n%s\n' "$latest" "$installed" | sort -V | tail -n1)
  if [ "$older" = "$installed" ] && [ "$latest" != "$installed" ]; then
    echo "[!] installed $installed is NEWER than latest release $latest (local build?)."
    echo "    refusing to downgrade. Publish a new release or pass --allow-downgrade."
    exit 1
  fi
fi

name="helmd.tgz"
asset=$(printf '%s' "$release" | node -e '
let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{
 const r=JSON.parse(d),a=(r.assets||[]).filter(a=>a.name==="helmd.tgz");
 const url="https://github.com/ADWMC/helm-d/releases/download/"+r.tag_name+"/helmd.tgz";
 if(a.length!==1||!/^sha256:[a-f0-9]{64}$/i.test(a[0].digest||"")||a[0].browser_download_url!==url) { console.error("release asset or sha256 digest invalid");process.exitCode=1;return; }
 console.log(a[0].digest.slice(7).toLowerCase());console.log(url);
})')
expected=$(printf '%s\n' "$asset" | head -n1)
url=$(printf '%s\n' "$asset" | tail -n1)
cache="$DSH_HOME/.tgz-cache"
mkdir -p "$cache"
tgz="$cache/$name"

echo "[1/2] downloading $name ..."
curl -fsSL -o "$tgz" "$url"
node -e 'const fs=require("fs"),c=require("crypto");const actual=c.createHash("sha256").update(fs.readFileSync(process.argv[1])).digest("hex");if(actual!==process.argv[2]){console.error("release asset sha256 mismatch; installation refused");process.exitCode=1;}' "$(native_path "$tgz")" "$expected"

echo "[2/2] installing into profile '$PROFILE' ..."
if command -v dsh >/dev/null 2>&1; then
  dsh plugin --profile "$PROFILE" add "$tgz"
else
  npx --yes @deepseek-ai/dsh plugin --profile "$PROFILE" add "$tgz"
fi

# pnpm's atomic swap can leave tmp dirs behind; sweep once more post-install
remove_legacy_bundles

echo "[done] helm-d -> $latest"
echo "Restart dsh to load the updated bundle; its preset is checked and repaired at host startup."
