#!/usr/bin/env bash
set -euo pipefail

# Remote Spark (Linux) isolated release builder for AutoPacs PLAN-011.
# Runs in a detached git worktree pinned to refs/tags/<tag>, verifies that the
# resolved commit matches --expected-commit, builds & packages the portable
# bundle, verifies the 4 frozen artifacts (SHA-256 + bytes), unpacks into a
# temp directory to execute `--self-check`, and cleans up all temporary trees.

export PATH="$HOME/.cargo/bin:$HOME/.bun/bin:$HOME/.local/share/pnpm/bin:$HOME/.local/bin:/home/zpm/autostack/plan-artifacts/plan-041/toolbin:/usr/local/bin:$PATH:/usr/bin:/bin"

PRODUCT=""
TAG=""
EXPECTED_COMMIT=""
AUTOSTACK_ROOT="${AUTOSTACK_ROOT:-/home/zpm/autostack}"
REPO_DIR=""
PACS_ROOT=""
PREP_DIR=""
WORKTREE_ROOT=""
OUTPUT_DIR=""
OS_NAME="linux"
ARCH="aarch64"
SKIP_FETCH=0
KEEP_WORKTREE=0
SKIP_SELF_CHECK=0

usage() {
  cat <<'EOF'
Usage: spark-build-release.sh --product <id> --tag <vX.Y.Z> --expected-commit <sha40> [options]

Options:
  --product <id>             Product ID (e.g. auto-todo)
  --tag <vX.Y.Z>             Git release tag to build
  --expected-commit <sha40>  Required 40-char lowercase hex commit SHA
  --autostack-root <dir>     Root directory containing Auto repos (default: /home/zpm/autostack)
  --repo-dir <dir>           Product repo checkout (default: <autostack-root>/<product>)
  --pacs-root <dir>          auto-pacs checkout (default: <autostack-root>/auto-pacs)
  --prep-dir <dir>           Payload tools prep dir (default: <autostack-root>/plan-artifacts/payload-prep)
  --worktree-root <dir>      Temp detached worktree root (default: <autostack-root>/release-work)
  --output-dir <dir>         Frozen artifact output dir (default: <autostack-root>/release-out/<product>/<tag>/<os>-<arch>)
  --os <name>                Target OS (default: linux)
  --arch <name>              Target arch (default: aarch64)
  --skip-fetch               Do not run `git fetch --tags --force origin`
  --keep-worktree            Keep detached worktree after exit (for debugging)
  --skip-self-check          Skip unpacking ZIP and running --self-check
  -h, --help                 Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --product) PRODUCT="${2:-}"; shift 2 ;;
    --tag) TAG="${2:-}"; shift 2 ;;
    --expected-commit) EXPECTED_COMMIT="${2:-}"; shift 2 ;;
    --autostack-root) AUTOSTACK_ROOT="${2:-}"; shift 2 ;;
    --repo-dir) REPO_DIR="${2:-}"; shift 2 ;;
    --pacs-root) PACS_ROOT="${2:-}"; shift 2 ;;
    --prep-dir) PREP_DIR="${2:-}"; shift 2 ;;
    --worktree-root) WORKTREE_ROOT="${2:-}"; shift 2 ;;
    --output-dir) OUTPUT_DIR="${2:-}"; shift 2 ;;
    --os) OS_NAME="${2:-}"; shift 2 ;;
    --arch) ARCH="${2:-}"; shift 2 ;;
    --skip-fetch) SKIP_FETCH=1; shift ;;
    --keep-worktree) KEEP_WORKTREE=1; shift ;;
    --skip-self-check) SKIP_SELF_CHECK=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "ERROR: unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ -z "$PRODUCT" ]]; then
  echo "ERROR: --product is required" >&2
  exit 2
fi
if [[ -z "$TAG" ]]; then
  echo "ERROR: --tag is required" >&2
  exit 2
fi
if [[ ! "$EXPECTED_COMMIT" =~ ^[0-9a-f]{40}$ ]]; then
  echo "ERROR: --expected-commit must be 40 lowercase hex chars, got: ${EXPECTED_COMMIT}" >&2
  exit 2
fi

REPO_DIR="${REPO_DIR:-${AUTOSTACK_ROOT}/${PRODUCT}}"
PACS_ROOT="${PACS_ROOT:-${AUTOSTACK_ROOT}/auto-pacs}"
PREP_DIR="${PREP_DIR:-${AUTOSTACK_ROOT}/plan-artifacts/payload-prep}"
WORKTREE_ROOT="${WORKTREE_ROOT:-${AUTOSTACK_ROOT}/release-work}"
OUTPUT_DIR="${OUTPUT_DIR:-${AUTOSTACK_ROOT}/release-out/${PRODUCT}/${TAG}/${OS_NAME}-${ARCH}}"

if [[ ! -d "$REPO_DIR" ]]; then
  echo "ERROR: product repository directory not found: $REPO_DIR" >&2
  exit 2
fi

if ! command -v git >/dev/null 2>&1; then
  echo "ERROR: required tool missing from PATH: git" >&2
  exit 2
fi
if ! command -v unzip >/dev/null 2>&1; then
  echo "ERROR: required tool missing from PATH: unzip" >&2
  exit 2
fi

JS_RUNTIME=""
if command -v bun >/dev/null 2>&1; then
  JS_RUNTIME="bun"
elif command -v node >/dev/null 2>&1; then
  JS_RUNTIME="node"
else
  echo "ERROR: required JS runtime missing from PATH: bun or node" >&2
  exit 2
fi

SAFE_TAG="${TAG//[^A-Za-z0-9._-]/_}"
SAFE_PRODUCT="${PRODUCT//[^A-Za-z0-9._-]/_}"
WORKTREE_DIR="${WORKTREE_ROOT}/${SAFE_PRODUCT}-${SAFE_TAG}"
TMP_UNPACK_DIR=""
WORKTREE_CREATED=0

cleanup() {
  local exit_code=$?
  if [[ -n "$TMP_UNPACK_DIR" && -d "$TMP_UNPACK_DIR" ]]; then
    rm -rf "$TMP_UNPACK_DIR" || true
  fi
  if [[ "$WORKTREE_CREATED" -eq 1 && "$KEEP_WORKTREE" -eq 0 && -d "$WORKTREE_DIR" ]]; then
    git -C "$REPO_DIR" worktree remove --force "$WORKTREE_DIR" >/dev/null 2>&1 || rm -rf "$WORKTREE_DIR" || true
    git -C "$REPO_DIR" worktree prune >/dev/null 2>&1 || true
  fi
  exit "$exit_code"
}
trap cleanup EXIT

if [[ "$SKIP_FETCH" -eq 0 ]]; then
  echo "[spark] fetching tags from origin in ${REPO_DIR}..."
  git -C "$REPO_DIR" fetch --tags --force origin
fi

if ! git -C "$REPO_DIR" rev-parse --verify "refs/tags/${TAG}" >/dev/null 2>&1; then
  echo "ERROR: tag refs/tags/${TAG} not found in ${REPO_DIR}" >&2
  exit 1
fi

TAG_COMMIT="$(git -C "$REPO_DIR" rev-list -n 1 "refs/tags/${TAG}")"
if [[ "$TAG_COMMIT" != "$EXPECTED_COMMIT" ]]; then
  echo "ERROR: commit mismatch for tag ${TAG}: expected ${EXPECTED_COMMIT}, remote repo has ${TAG_COMMIT}" >&2
  exit 1
fi

mkdir -p "$WORKTREE_ROOT"
if [[ -e "$WORKTREE_DIR" ]]; then
  echo "[spark] removing stale worktree at ${WORKTREE_DIR}..."
  git -C "$REPO_DIR" worktree remove --force "$WORKTREE_DIR" >/dev/null 2>&1 || rm -rf "$WORKTREE_DIR"
  git -C "$REPO_DIR" worktree prune >/dev/null 2>&1 || true
fi

echo "[spark] creating detached worktree ${WORKTREE_DIR} @ ${TAG} (${EXPECTED_COMMIT})..."
git -C "$REPO_DIR" worktree add --detach "$WORKTREE_DIR" "refs/tags/${TAG}"
WORKTREE_CREATED=1

WT_HEAD="$(git -C "$WORKTREE_DIR" rev-parse HEAD)"
if [[ "$WT_HEAD" != "$EXPECTED_COMMIT" ]]; then
  echo "ERROR: detached worktree HEAD mismatch: expected ${EXPECTED_COMMIT}, got ${WT_HEAD}" >&2
  exit 1
fi

rm -rf "$OUTPUT_DIR"
mkdir -p "$(dirname "$OUTPUT_DIR")"

PACKAGER_BIN="${PACS_PACKAGER:-${PREP_DIR}/build-packager/pacs-packager}"
if [[ ! -f "$WORKTREE_DIR/scripts/build-release.sh" ]]; then
  if [[ ! -x "$PACKAGER_BIN" ]]; then
    if [[ ! -f "$PACS_ROOT/scripts/prepare-payload-tools.mjs" ]]; then
      echo "ERROR: pacs-packager not found at ${PACKAGER_BIN} and prepare-payload-tools.mjs missing under ${PACS_ROOT}" >&2
      exit 1
    fi
    if [[ -z "${PACS_AUTO_EXE:-}" && -x "${AUTOSTACK_ROOT}/auto-man/target/debug/auto" ]]; then
      export PACS_AUTO_EXE="${AUTOSTACK_ROOT}/auto-man/target/debug/auto"
    fi
    echo "[spark] preparing A2R payload tools under ${PREP_DIR}..."
    "$JS_RUNTIME" "$PACS_ROOT/scripts/prepare-payload-tools.mjs" --out "$PREP_DIR"
  fi
  if [[ ! -x "$PACKAGER_BIN" ]]; then
    echo "ERROR: pacs-packager executable not found at ${PACKAGER_BIN}" >&2
    exit 1
  fi
  export PACS_PACKAGER="$PACKAGER_BIN"
fi

echo "[spark] building ${PRODUCT} ${TAG} (${OS_NAME}/${ARCH})..."
if [[ -f "$WORKTREE_DIR/scripts/build-release.sh" ]]; then
  mkdir -p "$OUTPUT_DIR"
  "${BASH:-bash}" "$WORKTREE_DIR/scripts/build-release.sh" \
    --tag "$TAG" \
    --commit "$EXPECTED_COMMIT" \
    --output-dir "$OUTPUT_DIR" \
    --packager "${PACS_PACKAGER:-$PACKAGER_BIN}" \
    --pacs-root "$PACS_ROOT" \
    --os "$OS_NAME" \
    --arch "$ARCH"
else
  if [[ ! -f "$WORKTREE_DIR/scripts/package-portable.mjs" ]]; then
    echo "ERROR: worktree has neither scripts/build-release.sh nor scripts/package-portable.mjs: ${WORKTREE_DIR}" >&2
    exit 1
  fi
  if [[ -f "$WORKTREE_DIR/scripts/build-portable-inputs.mjs" ]]; then
    "$JS_RUNTIME" "$WORKTREE_DIR/scripts/build-portable-inputs.mjs" --autostack-root "$AUTOSTACK_ROOT"
  fi
  "$JS_RUNTIME" "$WORKTREE_DIR/scripts/package-portable.mjs" \
    --output-dir "$OUTPUT_DIR" \
    --commit "$EXPECTED_COMMIT" \
    --tag "$TAG" \
    --os "$OS_NAME" \
    --arch "$ARCH" \
    --packager "$PACKAGER_BIN" \
    --pacs-root "$PACS_ROOT"
fi

VERIFY_JSON="$("$JS_RUNTIME" -e '
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const outDir = process.argv[1];
const expectedCommit = process.argv[2];
const expectedOs = process.argv[3];
const expectedArch = process.argv[4];
const product = process.argv[5];
const tag = process.argv[6];

const files = fs.readdirSync(outDir);
const zips = files.filter((f) => f.endsWith(".zip"));
if (zips.length !== 1) {
  throw new Error(`expected exactly 1 .zip in ${outDir}, found ${zips.length}: ${zips.join(", ")}`);
}
const zipName = zips[0];
const required = [zipName, `${zipName}.sha256`, `${zipName}.filemap.json`, `${zipName}.artifact.json`];
for (const name of required) {
  if (!fs.existsSync(path.join(outDir, name))) {
    throw new Error(`missing required frozen artifact: ${name}`);
  }
}
const zipBuf = fs.readFileSync(path.join(outDir, zipName));
const actualSha = crypto.createHash("sha256").update(zipBuf).digest("hex");
const shaLine = fs.readFileSync(path.join(outDir, `${zipName}.sha256`), "utf8").trim().split(/\s+/)[0].toLowerCase();
if (shaLine !== actualSha) {
  throw new Error(`.sha256 mismatch for ${zipName}: file says ${shaLine}, actual is ${actualSha}`);
}
const artifact = JSON.parse(fs.readFileSync(path.join(outDir, `${zipName}.artifact.json`), "utf8"));
if (artifact.sha256 !== actualSha) {
  throw new Error(`artifact.json sha256 mismatch: expected ${actualSha}, got ${artifact.sha256}`);
}
if (artifact.bytes !== zipBuf.length) {
  throw new Error(`artifact.json bytes mismatch: expected ${zipBuf.length}, got ${artifact.bytes}`);
}
if (artifact.source_commit !== expectedCommit) {
  throw new Error(`artifact.json source_commit mismatch: expected ${expectedCommit}, got ${artifact.source_commit}`);
}
if (artifact.id !== product || artifact.os !== expectedOs || artifact.arch !== expectedArch) {
  throw new Error(`artifact identity mismatch: got ${artifact.id} ${artifact.os}/${artifact.arch}`);
}
// Validate filemap JSON
JSON.parse(fs.readFileSync(path.join(outDir, `${zipName}.filemap.json`), "utf8"));

const summary = {
  product,
  tag,
  os: expectedOs,
  arch: expectedArch,
  source_commit: expectedCommit,
  zip: zipName,
  bytes: zipBuf.length,
  sha256: actualSha,
  entrypoint: artifact.entrypoint,
  assets: required,
  verified_at: new Date().toISOString(),
};
fs.writeFileSync(path.join(outDir, "manifest-summary.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
process.stdout.write(JSON.stringify(summary));
' "$OUTPUT_DIR" "$EXPECTED_COMMIT" "$OS_NAME" "$ARCH" "$PRODUCT" "$TAG")"

ZIP_NAME="$("$JS_RUNTIME" -e 'console.log(JSON.parse(process.argv[1]).zip)' "$VERIFY_JSON")"
ENTRYPOINT="$("$JS_RUNTIME" -e 'console.log(JSON.parse(process.argv[1]).entrypoint)' "$VERIFY_JSON")"

if [[ "$SKIP_SELF_CHECK" -eq 0 ]]; then
  TMP_UNPACK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/autopacs-selfcheck-XXXXXX")"
  echo "[spark] unpacking ${ZIP_NAME} and running ${ENTRYPOINT} --self-check..."
  unzip -q -o "${OUTPUT_DIR}/${ZIP_NAME}" -d "$TMP_UNPACK_DIR"
  ENTRY_PATH="${TMP_UNPACK_DIR}/${ENTRYPOINT}"
  if [[ ! -f "$ENTRY_PATH" ]]; then
    echo "ERROR: unpacked entrypoint missing: ${ENTRY_PATH}" >&2
    exit 1
  fi
  if [[ ! -x "$ENTRY_PATH" ]]; then
    chmod +x "$ENTRY_PATH" 2>/dev/null || true
  fi
  if [[ ! -x "$ENTRY_PATH" ]]; then
    echo "ERROR: unpacked entrypoint is not executable: ${ENTRY_PATH}" >&2
    exit 1
  fi
  "$ENTRY_PATH" --self-check
fi

echo "[spark] OK"
cat "${OUTPUT_DIR}/manifest-summary.json"
