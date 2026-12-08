import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = path.resolve(__dirname, "..");

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

function extractImportSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const staticImportRe =
    /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g;
  for (const match of source.matchAll(staticImportRe)) {
    specifiers.push(match[1]);
  }
  return specifiers;
}

function checkForbiddenImports(
  layerDir: string,
  forbiddenPrefixes: string[],
): string[] {
  const files = collectTsFiles(path.join(SRC_ROOT, layerDir));
  const violations: string[] = [];

  for (const filePath of files) {
    const relPath = path.relative(SRC_ROOT, filePath);
    const imports = extractImportSpecifiers(readFileSync(filePath, "utf8"));
    for (const spec of imports) {
      const hit = forbiddenPrefixes.find(
        (prefix) => spec === prefix || spec.startsWith(prefix),
      );
      if (hit) {
        violations.push(`${relPath} imports "${spec}" (forbidden: ${hit})`);
      }
    }
  }

  return violations;
}

describe("hexagonal architecture dependency boundaries", () => {
  it("keeps domain policies pure (no application, infrastructure, UI, Next.js, or AI SDK imports)", () => {
    const violations = checkForbiddenImports("domain", [
      "@/application/",
      "@/infrastructure/",
      "@/frontend/",
      "@/app/",
      "@/backend/",
      "@google/genai",
      "next",
      "react",
    ]);

    expect(violations).toEqual([]);
  });

  it("keeps application ports and use-cases decoupled from infrastructure, UI, Next.js, and AI SDKs", () => {
    const violations = checkForbiddenImports("application", [
      "@/infrastructure/",
      "@/frontend/",
      "@/app/",
      "@/backend/",
      "@google/genai",
      "next",
      "react",
    ]);

    expect(violations).toEqual([]);
  });

  it("keeps infrastructure adapters decoupled from frontend UI and Next.js routes", () => {
    const violations = checkForbiddenImports("infrastructure", [
      "@/frontend/",
      "@/app/",
      "@/backend/",
      "react",
    ]);

    expect(violations).toEqual([]);
  });

  it("keeps frontend components isolated from domain, application, infrastructure, and AI SDKs", () => {
    const violations = checkForbiddenImports("frontend", [
      "@/domain/",
      "@/application/",
      "@/infrastructure/",
      "@/backend/",
      "@google/genai",
    ]);

    expect(violations).toEqual([]);
  });

  it("ensures inbound API routes depend on the composition container rather than legacy backend or raw AI SDK", () => {
    const violations = checkForbiddenImports("app/api", [
      "@/backend/",
      "@google/genai",
      "@/domain/",
    ]);

    expect(violations).toEqual([]);
  });

  it("ensures no remaining code imports legacy @/backend/ modules", () => {
    const allFiles = collectTsFiles(SRC_ROOT);
    const legacyHits: string[] = [];

    for (const filePath of allFiles) {
      const relPath = path.relative(SRC_ROOT, filePath);
      const imports = extractImportSpecifiers(readFileSync(filePath, "utf8"));
      for (const spec of imports) {
        if (spec.startsWith("@/backend/")) {
          legacyHits.push(`${relPath} -> ${spec}`);
        }
      }
    }

    expect(legacyHits).toEqual([]);
  });
});
