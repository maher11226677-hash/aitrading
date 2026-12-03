import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { allowBridgeRequest, isBridgeAuthorizationValid, isConfiguredBridgeToken, recordMarketBatch, validateMarketBatch } from "../mt4-bridge";

async function startServer() {
  const app = express();
  const server = createServer(app);
  // The bridge route is mounted before the general parser so its own strict
  // size limit and authentication run before request-body parsing.
  app.post(
    "/api/mt4/quotes",
    (req, res, next) => {
      if (!isConfiguredBridgeToken()) return res.status(503).json({ error: "bridge_not_configured" });
      if (!allowBridgeRequest(req.ip || req.socket.remoteAddress || "unknown")) return res.status(429).json({ error: "rate_limited" });
      const authorization = req.get("authorization");
      if (!authorization?.startsWith("Bearer ")) return res.status(401).json({ error: "missing_or_malformed_authorization" });
      if (!isBridgeAuthorizationValid(authorization)) return res.status(401).json({ error: "token_mismatch" });
      next();
    },
    express.json({ limit: "256kb", type: "application/json" }),
    (req, res) => {
      const batch = validateMarketBatch(req.body);
      if (!batch) return res.status(400).json({ error: "invalid_market_batch" });
      recordMarketBatch(batch);
      res.set("Cache-Control", "no-store").status(200).json({ acceptedQuotes: batch.quotes.length, acceptedCandleSeries: batch.candles.length, receivedAt: Date.now() });
    },
  );
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => console.log(`Server listening on port ${port}`));
}

startServer().catch(error => { console.error(error); process.exit(1); });
