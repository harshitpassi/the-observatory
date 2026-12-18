import fs from "node:fs";
import { randomUUID } from "node:crypto";

// Keep incomplete files out of the active namespace. Same-volume rename is atomic.
export function publish(path: string, value: unknown, backup = false) {
  const stage = path + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(stage, JSON.stringify(value, null, 2), {
      flag: "wx",
      flush: true,
    });
    if (backup && fs.existsSync(path)) {
      const rollback = stage + ".previous";
      try {
        fs.copyFileSync(path, rollback);
        fs.renameSync(rollback, path + ".previous");
      } finally {
        fs.rmSync(rollback, { force: true });
      }
    }
    fs.renameSync(stage, path);
  } finally {
    fs.rmSync(stage, { force: true });
  }
}
