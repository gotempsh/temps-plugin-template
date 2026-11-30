// SPDX-FileCopyrightText: 2024-2026 Temps Contributors
// SPDX-License-Identifier: MIT OR Apache-2.0

import pkg from "../package.json";

/**
 * The repository this template is published from. It releases its own image
 * with the placeholder identity, so only its tag is checked.
 */
export const TEMPLATE_REPOSITORY = "gotempsh/temps-plugin-template";

/** The parts of `package.json` a release is checked against. */
export interface ReleasePackage {
  name: string;
  version: string;
  author: string;
  repository: string;
  temps: { name: string };
}

/**
 * Refuse a release whose tag does not name the version in `package.json`, and,
 * in a repository created from the template, one that still carries the
 * template's identity or names another repository.
 */
export function validateRelease(tag: string, repository: string, project: ReleasePackage = pkg) {
  if (tag !== `v${project.version}`) throw new Error("Tag must equal v followed by package.json version.");
  if (repository.toLowerCase() === TEMPLATE_REPOSITORY) return;
  if (project.name.includes("your-scope") || project.author === "Your team" || project.temps.name === "my-plugin") throw new Error("Customize package name, author and plugin identity before releasing.");
  if (project.repository !== `https://github.com/${repository}`) throw new Error("package.json repository must match this GitHub repository.");
}

if (import.meta.main) validateRelease(process.env.GITHUB_REF_NAME ?? "", process.env.GITHUB_REPOSITORY ?? "");
