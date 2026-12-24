import { execSync } from "child_process";
import path from "path";

const testDbPath = path.resolve(__dirname, "../prisma/test.db");
process.env.DATABASE_URL = `file:${testDbPath.replace(/\\/g, "/")}`;
process.env.AUTH_SECRET = "test-secret-key-for-vitest";
process.env.DEFAULT_CURRENCY = "USD";
process.env.PAYMENT_PROVIDER = "mock";

// Push schema cleanly to isolated test.db before tests run
execSync("npx prisma db push --force-reset --skip-generate", {
  stdio: "pipe",
  env: process.env,
});
