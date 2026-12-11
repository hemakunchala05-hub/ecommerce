#!/usr/bin/env node
/**
 * Starts every local process without extra npm packages.
 * Usage: npm run dev
 */
const { spawn } = require("child_process");
const path = require("path");

const root = path.join(__dirname, "..");

const tasks = [
  ["user", "dev:user"],
  ["cart", "dev:cart"],
  ["product", "dev:product"],
  ["order", "dev:order"],
  ["payment", "dev:payment"],
  ["notif", "dev:notification"],
  ["gateway", "dev:gateway"],
  ["web", "dev:frontend"],
];

const children = tasks.map(([name, script]) => {
  const child = spawn("npm", ["run", script], {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  });
  child.on("exit", (code) => {
    if (code && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
});

const shutdown = () => {
  for (const child of children) {
    if (!child.killed) child.kill("SIGTERM");
  }
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
