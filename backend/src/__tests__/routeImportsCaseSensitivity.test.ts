import fs from "fs";
import path from "path";

const SRC_ROOT = path.resolve(__dirname, "..");
const ROUTES_DIR = path.join(SRC_ROOT, "routes");

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|js)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Verifies exact filesystem casing for every path segment so case-mismatched
 * imports fail on macOS/Windows just as they do on Linux in production.
 */
function hasExactCaseOnDisk(targetPath: string): boolean {
  const rel = path.relative(SRC_ROOT, targetPath);
  const parts = rel.split(path.sep);
  let cur = SRC_ROOT;
  for (const part of parts) {
    if (!fs.existsSync(cur)) return false;
    const entries = fs.readdirSync(cur);
    if (!entries.includes(part)) return false;
    cur = path.join(cur, part);
  }
  return true;
}

describe("Route controller imports case sensitivity (#457)", () => {
  it("resolves all controller imports in backend/src/routes with exact Linux-safe casing", () => {
    const routeFiles = walkFiles(ROUTES_DIR);
    const mismatches: string[] = [];
    const importRegex = /(?:from\s+['"]|require\(['"])(\.\.\/controllers\/[^'"]+)['"]/g;

    for (const file of routeFiles) {
      const content = fs.readFileSync(file, "utf8");
      let match: RegExpExecArray | null;
      while ((match = importRegex.exec(content)) !== null) {
        const spec = match[1];
        const base = path.resolve(path.dirname(file), spec);
        const candidates = [`${base}.ts`, `${base}.js`, path.join(base, "index.ts"), path.join(base, "index.js")];
        const existsCaseInsensitive = candidates.some((c) => fs.existsSync(c));
        const existsExactCase = candidates.some((c) => hasExactCaseOnDisk(c));

        if (existsCaseInsensitive && !existsExactCase) {
          mismatches.push(`${path.relative(SRC_ROOT, file)} -> ${spec}`);
        }
      }
    }

    expect(mismatches).toEqual([]);
  });

  it("loads enrollmentRoutes and payments route modules cleanly", () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const enrollmentRoutes = require("../routes/enrollmentRoutes").default;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const paymentsRoutes = require("../routes/payments").default;

    expect(typeof enrollmentRoutes).toBe("function");
    expect(typeof paymentsRoutes).toBe("function");
  });
});
