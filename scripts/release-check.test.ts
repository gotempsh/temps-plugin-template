// SPDX-FileCopyrightText: 2024-2026 Temps Contributors
// SPDX-License-Identifier: MIT OR Apache-2.0

import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { TEMPLATE_REPOSITORY, validateRelease, type ReleasePackage } from "./release-check";
import pkg from "../package.json";

const customized: ReleasePackage = {
  name: "@your-org/reports",
  version: "1.2.0",
  author: "Your organization",
  repository: "https://github.com/your-org/reports",
  temps: { name: "reports" },
};

describe("a repository created from the template", () => {
  test("releases a customized plugin whose tag names its version", () => {
    expect(() => validateRelease("v1.2.0", "your-org/reports", customized)).not.toThrow();
  });

  test("rejects a tag that is not v followed by the version", () => {
    for (const tag of ["v2.0.0", "1.2.0", "v1.2.0-rc.1", ""]) {
      expect(() => validateRelease(tag, "your-org/reports", customized)).toThrow("Tag must equal");
    }
  });

  test("refuses to release the template's identity unchanged", () => {
    expect(() => validateRelease(`v${pkg.version}`, "your-org/your-plugin")).toThrow("Customize");
    expect(() => validateRelease("v1.2.0", "your-org/reports", { ...customized, name: "@your-scope/reports" })).toThrow("Customize");
    expect(() => validateRelease("v1.2.0", "your-org/reports", { ...customized, temps: { name: "my-plugin" } })).toThrow("Customize");
    expect(() => validateRelease("v1.2.0", "your-org/reports", { ...customized, author: "Your team" })).toThrow("Customize");
  });

  test("refuses a package.json that names another repository", () => {
    expect(() => validateRelease("v1.2.0", "someone-else/reports", customized)).toThrow("must match this GitHub repository");
  });
});

describe("the template repository", () => {
  test("releases its own image with the placeholder identity when the tag names its version", () => {
    expect(() => validateRelease(`v${pkg.version}`, TEMPLATE_REPOSITORY)).not.toThrow();
  });

  test("still rejects a tag that is not v followed by the version", () => {
    expect(() => validateRelease("v99.0.0", TEMPLATE_REPOSITORY)).toThrow("Tag must equal");
  });

  test("is not a fork or a repository of the same name under another owner", () => {
    expect(() => validateRelease(`v${pkg.version}`, "your-org/temps-plugin-template")).toThrow("Customize");
  });
});

describe("the check the publish workflow runs", () => {
  async function run(tag: string, repository: string) {
    const child = Bun.spawn(["bun", join(import.meta.dir, "release-check.ts")], {
      env: { ...process.env, GITHUB_REF_NAME: tag, GITHUB_REPOSITORY: repository },
      stdout: "ignore",
      stderr: "pipe",
    });
    return { code: await child.exited, stderr: await new Response(child.stderr).text() };
  }

  test("passes for a release of the template repository", async () => {
    expect((await run(`v${pkg.version}`, TEMPLATE_REPOSITORY)).code).toBe(0);
  });

  test("fails, and says why, for an uncustomized copy of the template", async () => {
    const result = await run(`v${pkg.version}`, "your-org/your-plugin");
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain("Customize");
  });
});
