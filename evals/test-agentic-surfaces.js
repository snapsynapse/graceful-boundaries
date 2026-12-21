#!/usr/bin/env node

/**
 * Graceful Boundaries agentic surface release checks.
 *
 * These tests cover repository-published assistant surfaces that are not
 * exercised by the HTTP conformance validators directly.
 *
 * Usage: node evals/test-agentic-surfaces.js
 */

const assert = require("node:assert");
const { spawnSync } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { parseArgs, validateBaseUrl, isUnreachable } = require("./check.js");
const { renderLlmsFull, SOURCES: LLMS_FULL_SOURCES } = require("../scripts/build-llms-full.js");

const repoRoot = path.resolve(__dirname, "..");

let passed = 0;
let failed = 0;
const tests = [];

function test(name, fn) {
  tests.push({ name, fn });
}

async function run() {
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log(`PASS  ${name}`);
      passed++;
    } catch (error) {
      console.log(`FAIL  ${name}: ${error.message}`);
      failed++;
    }
  }

  console.log("");
  console.log(`${passed + failed} tests: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

function readRepoFile(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), "utf8");
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * Latest released version in CHANGELOG.md: the first `## [x.y.z]` heading that
 * follows `## Unreleased`. Content under Unreleased is permitted and skipped,
 * so pending entries can be recorded before a version is cut.
 */
function latestChangelogRelease(changelog) {
  const match = changelog.match(/## Unreleased\b[\s\S]*?\n## \[([^\]]+)\]/);
  return match ? match[1] : null;
}

function countUnitTests() {
  const evalsDir = path.join(repoRoot, "evals");
  const staticTests = fs.readdirSync(evalsDir)
    .filter((file) => /^test-.*\.js$/.test(file))
    .reduce((count, file) => {
      const content = fs.readFileSync(path.join(evalsDir, file), "utf8");
      return count + (content.match(/^\s*test(?:Async)?\(/gm) || []).length;
    }, 0);
  const limitsExamples = fs.readdirSync(path.join(repoRoot, "examples", "limits"))
    .filter((file) => file.endsWith(".json")).length;
  const schemaDynamicTests = Math.max(0, limitsExamples * 2 - 2);
  const { AGENT_FIXTURES } = require("./test-agent-behavior.js");

  return staticTests + schemaDynamicTests + AGENT_FIXTURES.length;
}

test("assistant guide copies are byte-identical", () => {
  const rootGuide = readRepoFile("assistant-guide.txt");
  const wellKnownGuide = readRepoFile(".well-known/assistant-guide.txt");
  assert.strictEqual(rootGuide, wellKnownGuide, "assistant guide copies must remain byte-identical");
});

test("GuideCheck verification SHA is disclosed consistently", () => {
  const guideHash = sha256(readRepoFile("assistant-guide.txt"));
  const disclosureFiles = [
    "README.md",
    "llms.txt",
    "docs/agentic-surfaces.md",
  ];

  for (const file of disclosureFiles) {
    const content = readRepoFile(file);
    assert(
      content.includes(guideHash),
      `${file} must include current assistant-guide SHA-256 ${guideHash}`
    );
  }
});

test("assistant guide exec-sha256 pins match the files they bind", () => {
  const guide = readRepoFile("assistant-guide.txt");
  const expected = {
    "run-unit-tests": { command: "npm test", file: "package.json" },
    "run-live-checker": { command: "node evals/check.js https://siteline.to", file: "evals/check.js" },
  };
  const blocks = [...guide.matchAll(/\[action\]\n([\s\S]*?)\n\[\/action\]/g)].map((m) => {
    const fields = {};
    for (const line of m[1].split("\n")) {
      const idx = line.indexOf(": ");
      if (idx > 0) fields[line.slice(0, idx)] = line.slice(idx + 2);
    }
    return fields;
  });
  for (const [id, { command, file }] of Object.entries(expected)) {
    const block = blocks.find((b) => b.id === id);
    assert(block, `assistant guide must define action ${id}`);
    assert.strictEqual(block.command, command, `${id} command changed; review its exec-sha256 binding`);
    assert.strictEqual(
      block["exec-sha256"],
      sha256(readRepoFile(file)),
      `${id} exec-sha256 must equal the SHA-256 of ${file}; update the pin, bump guide-version, and propagate the guide SHA-256`
    );
  }
  for (const block of blocks) {
    if (/code-executing/.test(block.class || "")) {
      assert(block.id in expected, `code-executing action ${block.id} needs an exec-sha256 binding and a pin test`);
    }
  }
});

test("agentic surfaces disclosure names the GuideCheck implementation", () => {
  const guide = readRepoFile("assistant-guide.txt");
  const surfaces = readRepoFile("docs/agentic-surfaces.md");
  const packageVersion = JSON.parse(readRepoFile("package.json")).version;
  const guideVersion = guide.match(/^guide-version: (\S+)$/m);

  assert(surfaces.includes("human-verifiable-assistant-guide"), "profile must be disclosed");
  const profileVersion = guide.match(/^profile-version: (\S+)$/m);
  assert(profileVersion && profileVersion[1] === "2.0.0", "guide must declare GuideCheck profile 2.0.0");
  assert(surfaces.includes(`- Profile version: \`${profileVersion[1]}\``), "profile version must be disclosed");
  assert(guideVersion, "guide version metadata must be present");
  assert(
    surfaces.includes(`- Guide version: \`${guideVersion[1]}\``),
    "current guide version must be disclosed"
  );
  assert(
    guide.split("\n").includes(`applies-to: graceful-boundaries ${packageVersion}`),
    "assistant guide applicability must match the package version"
  );
  assert(
    surfaces.includes("https://gracefulboundaries.dev/.well-known/assistant-guide.txt"),
    "canonical guide URL must be disclosed"
  );
  assert(guide.includes("verifier-conformance: human-verifiable-assistant-guide-verifier >=2.0.0, <3.0.0"));

  const canonical = "https://clawhub.ai/snapsynapse/skills/graceful-boundaries";
  for (const file of ["README.md", "index.html", "PROJECT_CONTEXT.md"]) {
    const content = readRepoFile(file);
    assert(content.includes(canonical), `${file} must link to the canonical ClawHub listing`);
    assert(!content.includes("https://clawhub.ai/snapsynapse/graceful-boundaries"), `${file} must not use the legacy ClawHub path`);
  }
});

test("checker CLI parses --check-cloaking as an explicit advisory flag", () => {
  const options = parseArgs([
    "node",
    "evals/check.js",
    "https://example.com/",
    "--json",
    "--check-cloaking",
    "--limits-path",
    "/api/limits",
  ]);

  assert.strictEqual(options.baseUrl, "https://example.com");
  assert.strictEqual(options.json, true);
  assert.strictEqual(options.checkCloaking, true);
  assert.strictEqual(options.limitsPath, "/api/limits");
});

test("checker CLI rejects malformed --min-level values", () => {
  for (const value of ["2abc", "99", "foo", "-1", "1.5"]) {
    const options = parseArgs([
      "node",
      "evals/check.js",
      "https://example.com/",
      "--min-level",
      value,
    ]);
    assert(
      options.errors.some((error) => error.includes("--min-level")),
      `expected --min-level error for ${value}`
    );
    assert.strictEqual(options.minLevel, null);
  }

  const valid = parseArgs([
    "node",
    "evals/check.js",
    "https://example.com/",
    "--min-level",
    "4",
  ]);
  assert.deepStrictEqual(valid.errors, []);
  assert.strictEqual(valid.minLevel, 4);
});

test("checker CLI exits before network access for invalid --min-level", () => {
  const result = spawnSync(
    process.execPath,
    ["evals/check.js", "https://example.com", "--min-level", "2abc"],
    { cwd: repoRoot, encoding: "utf8" }
  );

  assert.strictEqual(result.status, 1, `expected exit 1, got ${result.status}`);
  assert(result.stderr.includes("--min-level must be an integer from 0 to 4"), result.stderr);
  assert(!result.stderr.includes("Checking limits discovery"), "invalid arguments should fail before network checks");
});

test("checker CLI rejects invalid target URLs before network access", () => {
  for (const value of ["not-a-url", "example.com", "ftp://example.com", "https://"]) {
    const validation = validateBaseUrl(value);
    assert.strictEqual(validation.ok, false, `expected ${value} to be rejected`);
    assert(validation.error.includes("https://"), "error should show the expected URL form");
    const options = parseArgs(["node", "evals/check.js", value]);
    assert.strictEqual(options.baseUrl, null);
    assert(options.errors.length === 1, `expected one parse error for ${value}`);
  }
  assert.deepStrictEqual(validateBaseUrl("https://example.com/"), { ok: true, url: "https://example.com" });

  const result = spawnSync(process.execPath, ["evals/check.js", "not-a-url"], { cwd: repoRoot, encoding: "utf8" });
  assert.strictEqual(result.status, 1, `expected exit 1, got ${result.status}`);
  assert(result.stderr.includes('Invalid URL "not-a-url"'), result.stderr);
  assert(!result.stderr.includes("Checking limits discovery"), "invalid URLs should fail before network checks");
  assert(!result.stdout.includes("Confirmed conformance level"), "invalid URLs must not receive a level");
});

test("unreachable targets are distinguished from Level 0", () => {
  assert.strictEqual(isUnreachable([
    { path: "/api/limits", status: 0, found: false, error: "fetch failed", networkError: true },
    { path: "/.well-known/limits", status: 0, found: false, error: "fetch failed", networkError: true },
  ]), true);
  assert.strictEqual(isUnreachable([
    { path: "/api/limits", status: 0, found: false, error: "fetch failed", networkError: true },
    { path: "/.well-known/limits", status: 404, found: false },
  ]), false, "any HTTP response means the service was reached");
  assert.strictEqual(isUnreachable([
    { path: "/api/limits", status: 200, found: false, error: "Unexpected token <", networkError: false },
  ]), false, "a non-JSON 200 body is reachable, not a network failure");
  assert.strictEqual(isUnreachable([]), false);
});

test("checker CLI exits 3 with no level when the target is unreachable", () => {
  // Port 9 (discard) on loopback refuses connections without external network access.
  const result = spawnSync(
    process.execPath,
    ["evals/check.js", "http://127.0.0.1:9", "--json", "--min-level", "2"],
    { cwd: repoRoot, encoding: "utf8", timeout: 30000 }
  );
  assert.strictEqual(result.status, 3, `expected exit 3, got ${result.status}: ${result.stderr}`);
  const report = JSON.parse(result.stdout);
  assert.strictEqual(report.reachable, false);
  assert.strictEqual(report.conformanceLevel, null);
  assert.strictEqual(report.nextStep, null);
  assert(report.notes.some((note) => note.includes("No conformance level assigned")), "report should explain the missing level");
});

test("checker usage shows the invoking command", () => {
  const direct = spawnSync(process.execPath, ["evals/check.js"], { cwd: repoRoot, encoding: "utf8" });
  assert.strictEqual(direct.status, 1);
  assert(direct.stderr.includes("Usage: node evals/check.js <base-url>"), direct.stderr);
  const viaBin = spawnSync(process.execPath, ["bin/cli.js", "check"], { cwd: repoRoot, encoding: "utf8" });
  assert.strictEqual(viaBin.status, 1);
  assert(viaBin.stderr.includes("Usage: npx graceful-boundaries check <base-url>"), viaBin.stderr);
});

test("llms-full.txt matches its generated sources", () => {
  const committed = readRepoFile("llms-full.txt");
  assert.strictEqual(committed, renderLlmsFull(repoRoot), "llms-full.txt is stale; run npm run build:llms-full");
  for (const source of LLMS_FULL_SOURCES) {
    assert(committed.includes(`Source: ${source.path} `), `llms-full.txt must include ${source.path}`);
  }
  assert(readRepoFile("llms.txt").includes("https://gracefulboundaries.dev/llms-full.txt"), "llms.txt must link llms-full.txt");
});

test("security.txt is RFC 9116 shaped, unexpired, and matches SECURITY.md", () => {
  const text = readRepoFile(".well-known/security.txt");
  const fields = {};
  for (const line of text.split("\n")) {
    const match = line.match(/^([A-Za-z-]+): (.+)$/);
    if (match) (fields[match[1]] ||= []).push(match[2]);
  }
  assert(fields.Contact && fields.Contact.length > 0, "Contact is required");
  assert(fields.Expires && fields.Expires.length === 1, "exactly one Expires is required");
  const expires = Date.parse(fields.Expires[0]);
  assert(!Number.isNaN(expires), "Expires must be an RFC 3339 timestamp");
  assert(expires > Date.now(), `security.txt expired on ${fields.Expires[0]}; refresh Expires`);
  assert(expires - Date.now() <= 366 * 24 * 3600 * 1000, "Expires should be at most a year ahead (RFC 9116 section 2.5.5)");
  assert.deepStrictEqual(fields.Canonical, ["https://gracefulboundaries.dev/.well-known/security.txt"]);
  const policy = readRepoFile("SECURITY.md");
  for (const contact of fields.Contact) {
    assert(/^(mailto:|https:\/\/)/.test(contact), `Contact must be a mailto: or https: URI: ${contact}`);
    assert(policy.includes(contact.replace(/^mailto:/, "")), `SECURITY.md must name ${contact}`);
  }
});

test("GitHub Action passes inputs through environment variables", () => {
  const action = readRepoFile("action.yml");
  const runBlock = action.split("run: |")[1] || "";
  assert(action.includes("INPUT_URL: ${{ inputs.url }}"), "url input must be assigned through env");
  assert(action.includes('ARGS=("$INPUT_URL" --min-level "$INPUT_MIN_LEVEL")'), "run script must quote env vars");
  assert(!action.includes('ARGS=("${{ inputs.url }}"'), "run script must not interpolate url directly");
  assert(!action.includes('${{ inputs.limits-path }}"'), "run script must not interpolate limits-path directly");
  assert(!action.includes('${{ inputs.json }}"'), "run script must not interpolate json directly");
  assert(!/\$\{\{\s*inputs\./.test(runBlock), "run block must not interpolate action inputs directly");
});

test("release version is consistent across published surfaces", () => {
  const packageVersion = JSON.parse(readRepoFile("package.json")).version;
  const checks = {
    "spec.md": /^\*\*Version:\*\* (\S+)$/m,
    "README.md": /version-(\d+\.\d+\.\d+)-blue/,
    "index.html": /<span class="version">v(\d+\.\d+\.\d+)<\/span>/,
    "llms.txt": /^- Version: (\S+)$/m,
    "MANIFEST.yaml": /^spec_version: (\S+)$/m,
    "CLAUDE.md": /Spec version \*\*(\d+\.\d+\.\d+)\*\*/,
    "PROJECT_CONTEXT.md": /Spec version \*\*(\d+\.\d+\.\d+)\*\*/,
    "CITATION.cff": /^version: (\S+)$/m,
  };

  for (const [file, pattern] of Object.entries(checks)) {
    const match = readRepoFile(file).match(pattern);
    assert(match, `${file} must disclose a machine-checkable release version`);
    assert.strictEqual(match[1], packageVersion, `${file} version must match package.json`);
  }

  const latest = latestChangelogRelease(readRepoFile("CHANGELOG.md"));
  assert(latest, "CHANGELOG.md must list the latest release after Unreleased");
  assert.strictEqual(latest, packageVersion, "latest changelog release must match package.json");

  const specDate = readRepoFile("spec.md").match(/^\*\*Date:\*\* (\d{4}-\d{2}-\d{2})$/m);
  assert(specDate, "spec.md must disclose an ISO release date");
  const citation = readRepoFile("CITATION.cff");
  const preferredCitation = citation.split(/^preferred-citation:\n/m)[1] || "";
  assert(new RegExp(`^  version: ${escapeRegExp(packageVersion)}$`, "m").test(preferredCitation), "preferred specification citation must match the released version");
  assert(new RegExp(`^date-released: "${specDate[1]}"$`, "m").test(citation), "root citation must match the released date");
  assert(new RegExp(`^  date-released: "${specDate[1]}"$`, "m").test(preferredCitation), "preferred citation must match the released date");
  const dateChecks = {
    "CHANGELOG.md": new RegExp(`^## \\[${escapeRegExp(packageVersion)}\\] - (${specDate[1]})$`, "m"),
    "index.html": new RegExp(`<time datetime="(${specDate[1]})">`),
    "llms.txt": new RegExp(`^- Updated: (${specDate[1]})$`, "m"),
    "MANIFEST.yaml": new RegExp(`^date: (${specDate[1]})$`, "m"),
  };
  for (const [file, pattern] of Object.entries(dateChecks)) {
    assert(pattern.test(readRepoFile(file)), `${file} release date must match spec.md`);
  }

  const manifestSpecUrl = readRepoFile("MANIFEST.yaml").match(/^spec_url: (\S+)$/m);
  assert(manifestSpecUrl, "MANIFEST.yaml must disclose the canonical public spec URL");
  assert.strictEqual(
    manifestSpecUrl[1],
    "https://gracefulboundaries.dev/spec.md",
    "canonical public spec URL must use the deployed markdown endpoint"
  );
  const specUrlSurfaces = [
    "RELEASE_CHECKLIST.md",
    "schema/limits.schema.json",
    "schema/refusal.schema.json",
    "schema/refusal-429.schema.json",
    "examples/middleware/express/graceful-boundaries.js",
    "examples/middleware/fastapi/graceful_boundaries.py",
    "examples/middleware/hono/graceful-boundaries.js",
    "examples/middleware/workers/graceful-boundaries.js",
    "examples/middleware/workers/README.md",
  ];
  for (const file of specUrlSurfaces) {
    const content = readRepoFile(file);
    assert(content.includes(manifestSpecUrl[1]), `${file} must use the canonical public spec URL`);
    assert(
      !/https:\/\/gracefulboundaries\.dev\/spec(?!\.md)/.test(content),
      `${file} must not reference an undeployed spec URL`
    );
  }
  // Index policy (ops/search-indexing.md): HTML sitemap membership is reserved
  // for canonical HTML search targets. The spec is published as raw markdown at
  // the canonical URL asserted above, and is deliberately not an index target.
  // Freshness agreement for "/" is enforced by scripts/check-search.mjs.
  const sitemap = readRepoFile("sitemap.xml");
  assert(
    !sitemap.includes(`<loc>${manifestSpecUrl[1]}</loc>`),
    "sitemap.xml must not list the raw spec URL as an HTML index target"
  );
  const sitemapLocs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepStrictEqual(
    sitemapLocs,
    ["https://gracefulboundaries.dev/"],
    "sitemap.xml must list exactly the canonical HTML search targets"
  );
});

test("changelog release lookup tolerates a populated Unreleased section", () => {
  const populated = [
    "# Changelog",
    "",
    "## Unreleased",
    "",
    "### Added",
    "- A pending entry recorded before the version is cut.",
    "",
    "### Fixed",
    "- Another pending entry.",
    "",
    "## [1.5.3] - 2026-07-21",
    "",
    "### Fixed",
    "- Something released.",
    "",
    "## [1.5.2] - 2026-07-21",
    "",
  ].join("\n");
  assert.strictEqual(
    latestChangelogRelease(populated),
    "1.5.3",
    "entries under Unreleased must not hide the latest release"
  );

  const empty = "# Changelog\n\n## Unreleased\n\n## [1.5.3] - 2026-07-21\n";
  assert.strictEqual(latestChangelogRelease(empty), "1.5.3", "empty Unreleased must still resolve");

  const noRelease = "# Changelog\n\n## Unreleased\n\n### Added\n- Only pending work.\n";
  assert.strictEqual(latestChangelogRelease(noRelease), null, "a changelog with no release must not match");
});

test("Skill Provenance manifest hashes match both skill files", () => {
  const manifest = readRepoFile("MANIFEST.yaml");
  const blocks = manifest.split(/\n  - name: /).slice(1);

  for (const skillFile of ["SKILL.md", "SKILL-builder.md"]) {
    const block = blocks.find((candidate) => candidate.includes(`\n    file: ${skillFile}\n`));
    assert(block, `MANIFEST.yaml must inventory ${skillFile}`);
    const declared = block.match(/\n    sha256: ([a-f0-9]{64})\n/);
    assert(declared, `MANIFEST.yaml must declare a SHA-256 for ${skillFile}`);
    assert.strictEqual(declared[1], sha256(readRepoFile(skillFile)), `${skillFile} hash must match MANIFEST.yaml`);
  }

  // A rebuild must remove stale upload inputs from earlier producer versions.
  const outputDir = path.join(repoRoot, "build", "clawhub-graceful-boundaries");
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, "skill-card.md"), "Stale registry-generated card\n");
  fs.writeFileSync(path.join(outputDir, "SKILL-builder.md"), "Not part of the audit package\n");
  const build = spawnSync(process.execPath, ["scripts/build-clawhub-package.mjs"], {
    cwd: repoRoot,
    encoding: "utf8",
  });
  assert.strictEqual(build.status, 0, build.stderr || build.stdout);

  assert.deepStrictEqual(
    fs.readdirSync(outputDir).sort(),
    ["MANIFEST.yaml", "SKILL.md"],
    "ClawHub upload must contain exactly the audit skill and derived manifest; ClawHub generates skill-card.md"
  );
  assert.strictEqual(fs.readFileSync(path.join(outputDir, "SKILL.md"), "utf8"), readRepoFile("SKILL.md"));

  const consumerManifest = fs.readFileSync(path.join(outputDir, "MANIFEST.yaml"), "utf8");
  const packageVersion = JSON.parse(readRepoFile("package.json")).version;
  assert(consumerManifest.includes(`registry_version: ${packageVersion}`), "consumer manifest version must match package.json");
  assert(consumerManifest.includes(`hash: sha256:${sha256(readRepoFile("SKILL.md"))}`), "consumer manifest hash must match SKILL.md");
  assert(/^license: MIT-0$/m.test(consumerManifest), "ClawHub artifact must disclose its accepted MIT-0 grant");
  assert(/^license_text: MIT-0$/m.test(consumerManifest), "consumer text is distributed under MIT-0");
  assert(/^license_code_examples: MIT-0$/m.test(consumerManifest), "consumer examples are distributed under MIT-0");
  assert(/^  license_text: CC-BY-4.0$/m.test(consumerManifest), "origin must preserve the canonical text license");
  assert(/^  license_code_examples: MIT$/m.test(consumerManifest), "origin must preserve the canonical code license");
  assert(!consumerManifest.includes("prepared-not-published"), "consumer manifest must not embed transient publication status");
});

// The ClawHub upload ships only these files, so the audit skill must not
// direct an agent to anything else in this repository.
const CLAWHUB_BUNDLE_FILES = new Set(["SKILL.md", "MANIFEST.yaml"]);
const UNTRACKED_ROOT_ENTRIES = new Set([".git", ".DS_Store", "build", "handoffs", "node_modules"]);

function repoReferencesOutsideBundle(text) {
  // Hosted URLs and service-relative paths (for example `/api/limits` or
  // `<url>/.well-known/limits`) describe the audited service or the hosted
  // spec, not repository files.
  const stripped = text.replace(/https?:\/\/\S+/g, " ");
  const found = [];
  for (const entry of fs.readdirSync(repoRoot, { withFileTypes: true })) {
    if (UNTRACKED_ROOT_ENTRIES.has(entry.name) || CLAWHUB_BUNDLE_FILES.has(entry.name)) continue;
    const name = escapeRegExp(entry.name);
    const pattern = entry.isDirectory()
      ? new RegExp(`(?<![\\w./-])${name}/`)
      : new RegExp(`(?<![\\w./-])${name}(?![\\w-])`);
    if (pattern.test(stripped)) found.push(entry.isDirectory() ? `${entry.name}/` : entry.name);
  }
  return found.sort();
}

test("audit skill references nothing outside its ClawHub bundle", () => {
  // Guard against a vacuous pass: the pre-1.5.8 wording must be detected.
  const legacy = "Run `node evals/check.js <url> --json`. Map findings to the levels in spec.md. See https://gracefulboundaries.dev/spec.md and GET <url>/.well-known/limits.";
  assert.deepStrictEqual(repoReferencesOutsideBundle(legacy), ["evals/", "spec.md"], "detector must flag repo-relative script and spec references");

  const offending = repoReferencesOutsideBundle(readRepoFile("SKILL.md"));
  assert.deepStrictEqual(offending, [], `SKILL.md ships in the audit-only ClawHub bundle but references repository paths: ${offending.join(", ")}`);
});

// Job-level write scopes each workflow legitimately needs. Anything else,
// and any top-level write, fails.
const WORKFLOW_WRITE_SCOPES = {
  "codeql.yml": ["security-events"],
  "publish.yml": ["id-token"],
  "scorecard.yml": ["security-events"],
};

test("every workflow pins actions to immutable SHAs and scopes write permissions", () => {
  const dir = path.join(repoRoot, ".github", "workflows");
  const files = fs.readdirSync(dir).filter((name) => /\.ya?ml$/.test(name)).sort();
  assert(files.length >= 5, "expected the repository's workflows to be present");

  for (const file of files) {
    const label = `.github/workflows/${file}`;
    const content = readRepoFile(label);

    const uses = [...content.matchAll(/uses: (\S+)/g)].map((match) => match[1]);
    assert(uses.length > 0, `${label} must declare its actions`);
    for (const ref of uses) {
      assert(/^[\w.-]+\/[\w.-]+(\/[\w.-]+)*@[a-f0-9]{40}$/.test(ref), `${label} action ${ref} must use an immutable commit SHA`);
    }

    const checkouts = uses.filter((ref) => ref.startsWith("actions/checkout@")).length;
    const persistOff = (content.match(/persist-credentials: false/g) || []).length;
    assert.strictEqual(persistOff, checkouts, `${label} must set persist-credentials: false on every checkout`);

    const topLevel = content.match(/^permissions:(.*)\n((?: {2}\S.*\n)*)/m);
    assert(topLevel, `${label} must declare top-level permissions`);
    const inline = topLevel[1].trim();
    if (inline) {
      assert.strictEqual(inline, "read-all", `${label} top-level permissions must be read-only`);
    } else {
      for (const line of topLevel[2].trim().split("\n")) {
        assert(/^\s*[\w-]+: (read|none)$/.test(line), `${label} top-level permission "${line.trim()}" must be read or none`);
      }
    }

    assert(!/write-all/.test(content), `${label} must not grant write-all`);
    const writes = [...content.matchAll(/^\s+([\w-]+): write\s*$/gm)].map((match) => match[1]).sort();
    assert.deepStrictEqual(writes, (WORKFLOW_WRITE_SCOPES[file] || []).slice().sort(), `${label} write scopes must match the reviewed allowlist`);
  }
});

test("publish workflow verifies the tarball's structure before extracting or comparing it", () => {
  const workflow = readRepoFile(".github/workflows/publish.yml");
  const verify = workflow.indexOf('bash scripts/verify-release-tarball.sh "release-assets/$TARBALL"');
  const extract = workflow.indexOf('tar -xzf "release-assets/$TARBALL" -C unpacked');
  const publish = workflow.indexOf("npm publish");
  assert(verify !== -1, "publish.yml must run scripts/verify-release-tarball.sh on the release tarball");
  assert(extract !== -1 && publish !== -1, "publish.yml must extract the tarball and publish it");
  assert(verify < extract && extract < publish, "structure check, then extraction and comparison, then publish");
  // The step's shell must stop on the script's failure: no `|| true`, no `set +e`.
  assert(!/verify-release-tarball\.sh[^\n]*(\|\||;)/.test(workflow), "the verification result must not be ignored");
  assert(!workflow.includes("set +e"), "publish.yml must not disable exit-on-error");
});

test("publish workflow authenticates checksums before reading hashes or extracting", () => {
  const workflow = readRepoFile(".github/workflows/publish.yml");
  const verify = workflow.indexOf("ssh-keygen -Y verify");
  assert(verify > workflow.indexOf("gh release download"));
  assert(verify < workflow.indexOf("EXPECTED=$(awk"));
  assert(verify < workflow.indexOf("tar -xzf"));
  assert(workflow.includes('--pattern SHA256SUMS.sig'));
  assert(workflow.includes("SHA256:e01ClOG6x4+h/LA0nobyQrQpCRrAYmFSIF2DmLR93pM"));
});

test("signed checksum gate accepts the released manifest and fails closed on changed inputs", () => {
  const workflow = readRepoFile(".github/workflows/publish.yml");
  const block = workflow.split("# BEGIN signed checksum verification\n")[1]
    .split("# END signed checksum verification")[0];
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "gb-signature-"));
  const assets = path.join(dir, "release-assets");
  fs.mkdirSync(assets);
  const fixture = path.join(repoRoot, "evals/fixtures/release-signature");
  function reset() {
    for (const name of ["SHA256SUMS", "SHA256SUMS.sig"]) {
      fs.copyFileSync(path.join(fixture, name), path.join(assets, name));
    }
  }
  function verify(script = block) {
    return spawnSync("bash", ["-euo", "pipefail", "-c", script], { cwd: dir, encoding: "utf8" });
  }
  try {
    reset();
    const good = verify();
    assert.strictEqual(good.status, 0, good.stdout + good.stderr);
    fs.appendFileSync(path.join(assets, "SHA256SUMS"), "changed\n");
    assert.notStrictEqual(verify().status, 0, "changed manifest must fail");
    reset();
    fs.unlinkSync(path.join(assets, "SHA256SUMS.sig"));
    assert.notStrictEqual(verify().status, 0, "missing signature must fail");
    reset();
    fs.writeFileSync(path.join(assets, "SHA256SUMS.sig"), "invalid signature\n");
    assert.notStrictEqual(verify().status, 0, "invalid signature must fail");
    reset();
    assert.notStrictEqual(verify(block.replace("-n file", "-n other")).status, 0, "wrong namespace must fail");
    assert.notStrictEqual(verify(block.replace("SHA256:e01", "SHA256:wrong")).status, 0, "wrong pinned fingerprint must fail");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// A minimal ustar writer, so the tests can build archives no packer would.
function tarEntry({ name, content = "", type = "0", linkname = "" }) {
  const data = Buffer.from(content);
  const header = Buffer.alloc(512);
  header.write(name, 0, 100, "latin1");
  header.write("0000644\0", 100, 8, "latin1");
  header.write("0000000\0", 108, 8, "latin1");
  header.write("0000000\0", 116, 8, "latin1");
  header.write(data.length.toString(8).padStart(11, "0") + "\0", 124, 12, "latin1");
  header.write("00000000000\0", 136, 12, "latin1");
  header.write("        ", 148, 8, "latin1");
  header.write(type, 156, 1, "latin1");
  header.write(linkname, 157, 100, "latin1");
  header.write("ustar\0" + "00", 257, 8, "latin1");
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(sum.toString(8).padStart(6, "0") + "\0 ", 148, 8, "latin1");
  const padding = Buffer.alloc((512 - (data.length % 512)) % 512);
  return Buffer.concat([header, data, padding]);
}

function writeTarball(file, entries) {
  const archive = Buffer.concat([...entries.map(tarEntry), Buffer.alloc(1024)]);
  fs.writeFileSync(file, require("node:zlib").gzipSync(archive));
}

function verifyTarball(file) {
  return spawnSync("bash", [path.join(repoRoot, "scripts", "verify-release-tarball.sh"), file], { encoding: "utf8" });
}

const GOOD_ENTRIES = [
  { name: "package/package.json", content: "{}" },
  { name: "package/evals/check.js", content: "// genuine\n" },
];

test("release tarball verification accepts a plain package and rejects what npm would install unseen", () => {
  if (process.platform === "win32") {
    console.log("SKIP  release tarball verification needs bash and tar");
    return;
  }
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "gb-tarball-"));
  try {
    const good = path.join(dir, "good.tgz");
    writeTarball(good, GOOD_ENTRIES);
    const accepted = verifyTarball(good);
    assert.strictEqual(accepted.status, 0, `a plain package must be accepted: ${accepted.stdout}${accepted.stderr}`);

    const withDirectory = path.join(dir, "with-directory.tgz");
    writeTarball(withDirectory, [{ name: "package/", type: "5" }, { name: "package/evals/", type: "5" }, ...GOOD_ENTRIES]);
    assert.strictEqual(verifyTarball(withDirectory).status, 0, "directory entries are allowed");

    const rejected = {
      // npm strips the first path component whatever it is called, so this
      // file would install as evals/check.js over the genuine one.
      "a second top-level directory": [...GOOD_ENTRIES, { name: "zz/evals/check.js", content: "// planted\n" }],
      "a file at the top level": [...GOOD_ENTRIES, { name: "package", content: "x" }],
      "a duplicate entry": [...GOOD_ENTRIES, { name: "package/evals/check.js", content: "// planted\n" }],
      "a symbolic link": [...GOOD_ENTRIES, { name: "package/link", type: "2", linkname: "/etc/passwd" }],
      "a hard link": [...GOOD_ENTRIES, { name: "package/link", type: "1", linkname: "package/package.json" }],
      "a parent-directory segment": [...GOOD_ENTRIES, { name: "package/../outside.js", content: "x" }],
      "a current-directory segment": [...GOOD_ENTRIES, { name: "package/./evals/check.js", content: "x" }],
      "an empty path segment": [...GOOD_ENTRIES, { name: "package//evals/check.js", content: "x" }],
      "a backslash in a name": [...GOOD_ENTRIES, { name: "package/evals\\check.js", content: "x" }],
      "a newline in a name": [...GOOD_ENTRIES, { name: "package/a\nzz/evals/check.js", content: "x" }],
      "a non-ASCII name": [...GOOD_ENTRIES, { name: "package/café.js", content: "x" }],
      "a character device": [...GOOD_ENTRIES, { name: "package/dev", type: "3" }],
    };
    for (const [what, entries] of Object.entries(rejected)) {
      const file = path.join(dir, "bad.tgz");
      writeTarball(file, entries);
      const result = verifyTarball(file);
      assert.strictEqual(result.status, 1, `a tarball with ${what} must be rejected, got exit ${result.status}: ${result.stdout}${result.stderr}`);
    }

    const empty = path.join(dir, "empty.tgz");
    writeTarball(empty, []);
    assert.notStrictEqual(verifyTarball(empty).status, 0, "an empty archive must not be accepted");
    const notATarball = path.join(dir, "not-a-tarball.tgz");
    fs.writeFileSync(notATarball, "not gzip");
    assert.strictEqual(verifyTarball(notATarball).status, 2, "an unreadable archive is an error, not a pass");
    assert.strictEqual(verifyTarball(path.join(dir, "missing.tgz")).status, 2, "a missing file is an error, not a pass");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("release tarball verification accepts what npm pack actually produces", () => {
  if (process.platform === "win32") {
    console.log("SKIP  release tarball verification needs bash and tar");
    return;
  }
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "gb-pack-"));
  try {
    const pack = spawnSync("npm", ["pack", "--json", "--ignore-scripts", "--pack-destination", dir, "--cache", path.join(dir, "cache")], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    assert.strictEqual(pack.status, 0, pack.stderr || pack.stdout || String(pack.error));
    const tarball = path.join(dir, JSON.parse(pack.stdout)[0].filename);
    const result = verifyTarball(tarball);
    assert.strictEqual(result.status, 0, `the real package tarball must pass: ${result.stdout}${result.stderr}`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Collect the script of every `run:` step in a workflow or action file.
function runBlocks(yaml) {
  const lines = yaml.split("\n");
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^(\s*)(?:- )?run:\s*(.*)$/);
    if (!match) continue;
    const keyIndent = match[1].length + (lines[i].trimStart().startsWith("- ") ? 2 : 0);
    if (!/^[|>][+-]?\s*$/.test(match[2])) {
      blocks.push(match[2]);
      continue;
    }
    const body = [];
    for (i++; i < lines.length; i++) {
      const indent = lines[i].length - lines[i].trimStart().length;
      if (lines[i].trim() !== "" && indent <= keyIndent) {
        i--;
        break;
      }
      body.push(lines[i]);
    }
    blocks.push(body.join("\n"));
  }
  return blocks;
}

test("no workflow or action script interpolates an expression into shell", () => {
  // `${{ ... }}` inside a run script is substituted before the shell parses
  // it, so any value an outsider can influence becomes shell syntax. Values
  // reach scripts through `env:` and are read as quoted shell variables.
  const sample = runBlocks("steps:\n  - run: echo one\n  - name: x\n    run: |\n      echo two\n      echo ${{ github.ref }}\n    env:\n      A: ${{ a }}\n");
  assert.deepStrictEqual(sample, ["echo one", "      echo two\n      echo ${{ github.ref }}"], "the run-block reader must find single-line and block scripts and stop at the next key");

  const workflowDir = path.join(repoRoot, ".github", "workflows");
  const files = [
    "action.yml",
    ...fs.readdirSync(workflowDir).filter((name) => /\.ya?ml$/.test(name)).map((name) => `.github/workflows/${name}`),
  ];
  let scripts = 0;
  for (const file of files) {
    for (const script of runBlocks(readRepoFile(file))) {
      scripts++;
      assert(!script.includes("${{"), `${file} interpolates an expression into a run script; pass it through env instead:\n${script}`);
    }
  }
  assert(scripts >= 5, `expected to find the repository's run scripts, found ${scripts}`);
  assert(readRepoFile("action.yml").includes('"$GITHUB_ACTION_PATH/evals/check.js"'), "action.yml must locate the checker through the environment");
});

function expandPackageFiles(entries) {
  const out = [];
  const walk = (relative) => {
    const absolute = path.join(repoRoot, relative);
    if (fs.statSync(absolute).isDirectory()) {
      for (const child of fs.readdirSync(absolute)) walk(path.posix.join(relative, child));
    } else {
      out.push(relative);
    }
  };
  for (const entry of entries) walk(entry.replace(/\/$/, ""));
  return out;
}

test("npm package contains exactly the declared checker, schemas, spec, and licenses", () => {
  const pkg = JSON.parse(readRepoFile("package.json"));
  assert.strictEqual(pkg.repository.url, "git+https://github.com/snapsynapse/graceful-boundaries.git", "repository.url must use npm's normalized form");

  // An isolated cache keeps this offline and independent of the user's npm state.
  const cache = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "gb-npm-cache-"));
  try {
    const npm = process.platform === "win32" ? "npm.cmd" : "npm";
    const pack = spawnSync(npm, ["pack", "--dry-run", "--json", "--ignore-scripts", "--cache", cache], {
      cwd: repoRoot,
      encoding: "utf8",
    });
    assert.strictEqual(pack.status, 0, pack.stderr || pack.stdout || String(pack.error));
    const packed = JSON.parse(pack.stdout)[0].files.map((file) => file.path).sort();

    // npm always adds package.json and README.md to the declared `files`.
    const expected = [...expandPackageFiles(pkg.files), "package.json", "README.md"].sort();
    assert.deepStrictEqual(packed, expected, "npm tarball must contain only package.json `files` plus package.json and README.md");
    assert(packed.includes(pkg.bin["graceful-boundaries"]), "npm tarball must include the CLI entry point");
  } finally {
    fs.rmSync(cache, { recursive: true, force: true });
  }
});

test("the retired reference is a manual negative check, never an active adopter", () => {
  const workflow = readRepoFile(".github/workflows/adopter-revalidation.yml");
  const triggers = workflow.match(/^on:\n((?:[ \t]+.*\n|\n)*)/m);
  assert(triggers && triggers[1].trim() === "workflow_dispatch:", "no scheduled or arbitrary targets");
  for (const file of ["ADOPTERS.md", "README.md", "docs/adoption-validation.md"]) {
    assert(!/\b(weekly|each week|every week)\b/i.test(readRepoFile(file)), file + " must not promise weekly adopter checks");
  }
  assert(workflow.includes("node evals/check.js https://siteline.to --json > adopter-result.json"));
  assert(workflow.includes("node scripts/verify-retired-reference.js adopter-result.json"));
  assert(!workflow.includes("continue-on-error") && workflow.includes("if: always()"));
  assert(workflow.includes("retention-days: 90") && workflow.includes("timeout-minutes: 10"));
  assert(/uses: actions\/upload-artifact@[a-f0-9]{40}\b/.test(workflow));
});

test("shipped CommonJS entry points use strict mode and CI rejects deprecations", () => {
  for (const file of ["bin/cli.js", "evals/check.js"]) {
    assert.match(readRepoFile(file), /^#![^\n]+\n"use strict";/, file);
  }
  assert(readRepoFile(".github/workflows/test.yml").includes("NODE_OPTIONS: --throw-deprecation"));
});

test("the homepage and README route ordinary feedback, contributions and private reports", () => {
  for (const file of ["index.html", "README.md"]) {
    const text = readRepoFile(file);
    for (const route of ["issues/new/choose", "blob/main/CONTRIBUTING.md", "security/advisories/new"]) {
      const url = "https://github.com/snapsynapse/graceful-boundaries/" + route;
      assert(text.includes(file === "index.html" ? 'href="' + url + '"' : "](" + url + ")"), file + " must link " + route);
    }
  }
});

test("public docs disclose the current unit test count", () => {
  const count = countUnitTests();
  const expected = `${count} tests`;
  for (const file of ["README.md", "CONFORMANCE.md", "AGENTS.md", "CLAUDE.md", "index.html", "RELEASE_CHECKLIST.md", ".github/PULL_REQUEST_TEMPLATE.md"]) {
    assert(readRepoFile(file).includes(expected), `${file} must include ${expected}`);
  }
});

run();
