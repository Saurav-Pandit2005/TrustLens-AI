import express from "express";
import cors from "cors";
import { env } from "./config/env.js";
import routes from "./routes/index.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

const app = express();

// Behind the Vite dev proxy / a reverse proxy, trust X-Forwarded-For so sessions record the real client IP.
app.set("trust proxy", "loopback");

app.use(cors({ origin: env.corsOrigins, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.disable("x-powered-by");

app.get("/health", (_req, res) => res.json({ status: "healthy", service: "trustlens-backend" }));
app.use("/api/v1", routes);

app.use(notFound);
app.use(errorHandler);

export default app;
