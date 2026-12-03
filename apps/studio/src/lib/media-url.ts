import path from "node:path";
import { resolveDataDir } from "@studio/core";

export function toMediaApiUrl(localPath: string | null | undefined): string {
  if (!localPath) return "";
  if (/^https?:\/\//i.test(localPath)) return localPath;
  const dataDir = resolveDataDir();
  const rel = path.relative(dataDir, path.resolve(localPath));
  if (!rel.startsWith("..")) {
    return `/api/media?file=${encodeURIComponent(rel)}`;
  }
  return "";
}

export function resolveSafeMediaPath(relFile: string): string | null {
  const dataDir = path.resolve(resolveDataDir());
  const normalized = path.normalize(relFile).replace(/^(\.\.(\/|\\|$))+/, "");
  const full = path.resolve(dataDir, normalized);
  if (!full.startsWith(dataDir + path.sep) && full !== dataDir) {
    return null;
  }
  return full;
}
