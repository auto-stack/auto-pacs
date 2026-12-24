import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

function newestExisting(candidates) {
  const existing = candidates.filter((file) => existsSync(file));
  existing.sort((left, right) => statSync(right).mtimeMs - statSync(left).mtimeMs);
  return existing[0];
}

export function resolveAutoExecutable() {
  if (process.env.PACS_AUTO_EXE) return process.env.PACS_AUTO_EXE;
  const roots = [
    process.env.AUTO_MAN_ROOT,
    join(repoRoot, "..", "auto-man"),
    join(repoRoot, "..", "..", "..", "auto-man"),
  ].filter(Boolean);
  const candidates = roots.flatMap((root) => [
    join(root, "target", "debug", "auto.exe"),
    join(root, "target", "debug", "deps", "auto.exe"),
  ]);
  return newestExisting(candidates) ?? "auto";
}

export function autoUiRoot() {
  return [
    process.env.AUTO_UI_ROOT,
    join(repoRoot, "..", "auto-ui"),
    join(repoRoot, "..", "..", "..", "auto-ui"),
  ]
    .filter(Boolean)
    .find(
      (root) =>
        existsSync(join(root, "node_modules", "playwright", "package.json")) ||
        existsSync(join(root, "target", "debug", "auto-ui-tool.exe")),
    );
}

export function resolveAutoUiTool() {
  const explicit = process.env.PACS_AUTO_UI_TOOL || process.env.AUTO_UI_TOOL_BIN;
  if (explicit) return explicit;
  const root = autoUiRoot();
  if (!root) return undefined;
  const candidates = [
    join(root, "target", "debug", "auto-ui-tool.exe"),
    join(root, "target", "debug", "deps", "auto-ui-tool.exe"),
  ];
  return newestExisting(candidates);
}
