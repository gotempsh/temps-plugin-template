// SPDX-FileCopyrightText: 2024-2026 Temps Contributors
// SPDX-License-Identifier: MIT OR Apache-2.0

import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HEADER_AUTH_SIGNATURE, PLUGIN_HELLO_PATH, PLUGIN_SECRET_ENV } from "@temps-sdk/plugin";
import pkg from "../package.json";

// Starts the plugin the way its container does: no arguments, the port and
// the secret Temps gave the deployment in the environment.
const SECRET = "secret-of-this-deployment";
let origin = "";
let dataDir = "";
let child: ReturnType<typeof Bun.spawn> | undefined;

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => (address && typeof address === "object" ? resolve(address.port) : reject(new Error("no port"))));
    });
  });
}

beforeAll(async () => {
  const port = await freePort();
  dataDir = await mkdtemp(join(tmpdir(), "plugin-service-"));
  origin = `http://127.0.0.1:${port}`;
  const env: Record<string, string | undefined> = { ...process.env, PORT: String(port), [PLUGIN_SECRET_ENV]: SECRET, TEMPS_PLUGIN_DATA_DIR: dataDir };
  // The deployment token is not what Temps authenticates with.
  delete env.TEMPS_API_TOKEN;
  child = Bun.spawn(["bun", "run", join(import.meta.dir, "index.ts")], { env, stdout: "ignore", stderr: "ignore" });
  for (let attempt = 0; attempt < 100; attempt++) {
    const healthy = await fetch(`${origin}/health`).then(response => response.ok, () => false);
    if (healthy) return;
    await Bun.sleep(50);
  }
  throw new Error("The plugin did not start as a service.");
});

afterAll(async () => {
  child?.kill();
  await child?.exited;
  await rm(dataDir, { recursive: true, force: true });
});

test("the manifest is given only to a caller that presents the deployment's secret", async () => {
  const stranger = await fetch(`${origin}${PLUGIN_HELLO_PATH}`);
  expect(stranger.status).toBe(401);

  const wrong = await fetch(`${origin}${PLUGIN_HELLO_PATH}`, { headers: { [HEADER_AUTH_SIGNATURE]: `${SECRET}-other` } });
  expect(wrong.status).toBe(401);

  const temps = await fetch(`${origin}${PLUGIN_HELLO_PATH}`, { headers: { [HEADER_AUTH_SIGNATURE]: SECRET } });
  expect(temps.status).toBe(200);
  const hello = await temps.json() as { manifest: { name: string; version: string; display_name?: string }; has_ui: boolean };
  expect(hello.manifest.name).toBe(pkg.temps.name);
  expect(hello.manifest.version).toBe(pkg.version);
  expect(hello.manifest.display_name).toBe(pkg.temps.title);
  expect(hello.has_ui).toBe(true);
});

test("the plugin's own routes do not answer a caller that is not Temps", async () => {
  for (const path of ["/", "/ui/", "/ui/app.js"]) {
    expect((await fetch(`${origin}${path}`)).status).toBe(401);
  }
});

test("the plugin's own routes wait for Temps to connect the platform channel", async () => {
  const response = await fetch(`${origin}/`, { headers: { [HEADER_AUTH_SIGNATURE]: SECRET } });
  expect(response.status).toBe(503);
});

test("the plugin refuses to start without the secret Temps gives every deployment", async () => {
  const env: Record<string, string | undefined> = { ...process.env, PORT: String(await freePort()), TEMPS_PLUGIN_DATA_DIR: dataDir };
  delete env[PLUGIN_SECRET_ENV];
  const unconfigured = Bun.spawn(["bun", "run", join(import.meta.dir, "index.ts")], { env, stdout: "ignore", stderr: "pipe" });
  // A plugin that started anyway would wait for Temps forever.
  const stop = setTimeout(() => unconfigured.kill(), 10_000);
  const code = await unconfigured.exited;
  clearTimeout(stop);
  expect(code).not.toBe(0);
  expect(await new Response(unconfigured.stderr).text()).toContain(`${PLUGIN_SECRET_ENV} is not set`);
}, 15_000);
