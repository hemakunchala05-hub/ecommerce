const { spawn } = require("child_process");
const path = require("path");
const axios = require("axios");

const ROOT = path.resolve(__dirname, "..");

const SERVICES = [
  { name: "user-service", dir: "services/user-service", entry: "src/server.js", port: 5001 },
  { name: "cart-service", dir: "services/cart-service", entry: "src/server.js", port: 5002 },
  { name: "api-gateway", dir: "api-gateway", entry: "src/server.js", port: 5003 },
  { name: "product-service", dir: "services/product-service", entry: "src/server.js", port: 5004 },
  { name: "order-service", dir: "services/order-service", entry: "src/server.js", port: 5005 },
  { name: "payment-service", dir: "services/payment-service", entry: "src/server.js", port: 5006 },
  { name: "notification-service", dir: "services/notification-service", entry: "src/server.js", port: 5007 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const waitForHealth = async (svc, timeoutMs = 25000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await axios.get(`http://127.0.0.1:${svc.port}/health`, { timeout: 2000 });
      if (res.status === 200) {
        console.log(`[OK] ${svc.name} (:${svc.port}) healthy`);
        return;
      }
    } catch {}
    await sleep(400);
  }
  throw new Error(`${svc.name} failed health check on port ${svc.port}`);
};

async function run() {
  const children = [];
  try {
    for (const svc of SERVICES) {
      const child = spawn("node", [svc.entry], {
        cwd: path.join(ROOT, svc.dir),
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      child.stderr.on("data", (d) => {
        const msg = d.toString().trim();
        if (msg) console.error(`[${svc.name} ERR] ${msg}`);
      });
      children.push(child);
    }

    await Promise.all(SERVICES.map((svc) => waitForHealth(svc)));
    console.log("ALL 7 SERVICES CONNECTED TO MONGODB ATLAS & HEALTHY!");
  } finally {
    for (const c of children) {
      c.kill("SIGTERM");
    }
  }
}

run().catch((err) => {
  console.error("Atlas startup check failed:", err.message);
  process.exit(1);
});
