import { hashPassword } from "../src/lib/auth";

async function main() {
  const password = process.argv[2];
  if (!password || password.length < 8) {
    console.error("Usage: pnpm hash:password <password-at-least-8-chars>");
    process.exit(1);
  }
  const hashed = await hashPassword(password);
  console.log("\nPBKDF2-SHA256 (100,000 iterations — Cloudflare Workers compatible):\n");
  console.log(hashed);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

