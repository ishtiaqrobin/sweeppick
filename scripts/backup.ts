import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function main() {
  const isLocal = process.argv.includes("--local");
  const backupsDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(backupsDir, { recursive: true });

  const dateStamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outFile = path.join(
    backupsDir,
    `sweeppick-db-${isLocal ? "local" : "remote"}-${dateStamp}.sql`
  );

  const npxBin = process.platform === "win32" ? "npx.cmd" : "npx";
  const args = [
    "wrangler",
    "d1",
    "export",
    "sweeppick-db",
    isLocal ? "--local" : "--remote",
    `--output=${outFile}`,
  ];

  execFileSync(npxBin, args, { stdio: "inherit", shell: process.platform === "win32" });
  console.log(`\nBackup saved to: ${outFile}`);
}

main();

