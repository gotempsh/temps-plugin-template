// SPDX-FileCopyrightText: 2024-2026 Temps Contributors
// SPDX-License-Identifier: MIT OR Apache-2.0

import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HEADER_AUTH_SIGNATURE, PLUGIN_HELLO_PATH, serviceAuthSecret } from "@temps-sdk/plugin";
import pkg from "../package.json";

// Starts the plugin the way its container does: no arguments, the port and
// the deployment token in the environment.
const TOKEN = "dt_fixture";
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
  child = Bun.spawn(["bun", "run", join(import.meta.dir, "index.ts")], {
    env: { ...process.env, PORT: String(port), TEMPS_API_TOKEN: TOKEN, TEMPS_PLUGIN_DATA_DIR: dataDir },
    stdout: "ignore",
    stderr: "ignore",
  });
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

test("the manifest is given only to the Temps instance that deployed the service", async () => {
  const stranger = await fetch(`${origin}${PLUGIN_HELLO_PATH}`);
  expect(stranger.status).toBe(401);

  const temps = await fetch(`${origin}${PLUGIN_HELLO_PATH}`, { headers: { [HEADER_AUTH_SIGNATURE]: serviceAuthSecret(TOKEN) } });
  expect(temps.status).toBe(200);
  const hello = await temps.json() as { manifest: { name: string; version: string }; has_ui: boolean };
  expect(hello.manifest.name).toBe(pkg.temps.name);
  expect(hello.manifest.version).toBe(pkg.version);
  expect(hello.has_ui).toBe(true);
});

test("the plugin's own routes do not answer a caller that is not Temps", async () => {
  const response = await fetch(`${origin}/`);
  expect(response.status).toBe(401);
});
