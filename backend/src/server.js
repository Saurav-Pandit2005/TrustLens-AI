import app from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { runMigrations } from "./config/migrations.js";
import { startDigestScheduler } from "./services/notify.js";

try {
  await connectDB();
  await runMigrations();
} catch (err) {
  console.error(`[db] Could not connect to MongoDB\n      ${err.message}`);
  process.exit(1);
}

app.listen(env.port, () => {
  console.log(`[api] TrustLens AI API  http://localhost:${env.port}/api/v1`);
  console.log(`[api] ML service        ${env.mlServiceUrl}`);
  console.log(`[mail] delivery         ${env.mailConfigured ? `SMTP (${env.smtp.host})` : "console only (SMTP_HOST not set)"}`);
  if (env.exposeDevCodes) {
    console.warn("[dev] SMTP is not configured: reset links / OTP codes are printed here AND echoed in API responses. Set SMTP_* (or NODE_ENV=production) to disable.");
  }
});

startDigestScheduler();
