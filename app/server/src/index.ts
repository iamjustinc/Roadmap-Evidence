import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { router } from "./api/routes.js";
import { getDashboardData } from "./dataService.js";

const PORT = Number(process.env.PORT ?? 4000);
// Loopback only: this adapter is a local-demo convenience over the existing
// `sf` CLI auth, not a hosted multi-user service. See docs/RUNBOOK.md.
const HOST = "127.0.0.1";

const app = express();
app.use((_req, res, next) => {
  // Defense in depth: never let a browser response carry a token/cookie, even
  // though nothing here sets one.
  res.removeHeader("X-Powered-By");
  next();
});
app.use(express.json());
app.use("/api", router);

const clientDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../client/public");
app.use(express.static(clientDir));

app.listen(PORT, HOST, () => {
  // eslint-disable-next-line no-console
  console.log(`Roadmap Evidence server listening on http://${HOST}:${PORT}`);
  getDashboardData().catch(() => {
    // First request will surface the connection error; nothing to do here.
  });
});
