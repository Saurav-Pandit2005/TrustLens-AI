import app from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";

try {
  await connectDB();
} catch (err) {
  console.error(`[db] Could not connect to MongoDB at ${env.mongoUri}\n      ${err.message}`);
  process.exit(1);
}

app.listen(env.port, () => {
  console.log(`[api] TrustLens AI API  http://localhost:${env.port}/api/v1`);
  console.log(`[api] ML service        ${env.mlServiceUrl}`);
});
