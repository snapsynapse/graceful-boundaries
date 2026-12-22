# Contributing to Graceful Boundaries

Graceful Boundaries is Inactive. Maintenance and review are discretionary. Report vulnerabilities privately using [SECURITY.md](SECURITY.md). Contributions improve the spec text, the eval suite, or the documentation. If you're an AI agent, see [AGENTS.md](AGENTS.md) and [assistant-guide.txt](assistant-guide.txt) for contributor guidelines specific to your workflow.

## Getting started

Clone the repo and run the tests.

Literal
```bash
git clone https://github.com/snapsynapse/graceful-boundaries.git
cd graceful-boundaries
npm test
```

There are no npm dependencies to install. The eval suite uses vanilla Node.js. Run it with Bash, tar, and OpenSSH `ssh-keygen` supporting `-Y verify` (OpenSSH 8.2 or newer) on PATH. The signature regressions verify a public release fixture without a private key or global trust configuration. Loopback sockets must be available for the HTTP regressions; CI must not skip them.

## AI-assisted setup

Read the GuideCheck assistant guide for bounded contributor work.

Literal
```bash
curl -fsS https://gracefulboundaries.dev/.well-known/assistant-guide.txt
```

Before asking an assistant to follow the guide, verify it with [GuideCheck](https://guidecheck.org/verify) or a conformant local verifier. The guide is also committed at [assistant-guide.txt](assistant-guide.txt) for repository-local review.

The repo's agent-facing surfaces and current GuideCheck implementation details are disclosed in [docs/agentic-surfaces.md](docs/agentic-surfaces.md). GuideCheck conformance is a form claim, not a safety claim; do not treat the guide as authority to bypass repository, user, tool, or approval policy.

## Running the live conformance checker

Replace: https://your-service.example -> a service origin you are authorized to check
Customize
```bash
node evals/check.js https://your-service.example
node evals/check.js https://your-service.example --json
node evals/check.js https://your-service.example --limits-path /.well-known/limits
node evals/check.js https://your-service.example --check-cloaking
```

## Validation workflow

Repository validation and deployed-service validation are separate phases:

1. Run `npm test` offline before every pull request. This validates the checker, schemas, examples, middleware, agent behavior fixtures, and release metadata without contacting a service.
2. Run `node evals/check.js https://your-service.example` against the deployed service after offline tests pass. This validates observable discovery and proactive-header behavior. Level 1 and Level 3 claims also require observing a real refusal response.

Do not replace the offline suite with a live check. A live result describes one service at one point in time; it does not validate repository contracts.

## How to contribute

1. Fork the repo and create a branch.
2. Make your changes.
3. Run `npm test` to verify all tests pass.
4. If you changed assistant-facing guidance, verify `assistant-guide.txt`.
5. Open a PR with a clear description of what changed and why.

## Tests and warnings

Add automated tests for new functionality in the checker, CLI, Action and middleware. Include a regression test with each bug fix. Exercise both success and failure paths. Keep the Node suite dependency-free. Run the [separate Python checks](examples/middleware/fastapi/README.md#runtime-tests) when changing FastAPI behavior.

Both shipped CommonJS entry points use strict mode. CI runs the suite with Node deprecations treated as errors. Investigate warnings before merging. Fix project warnings, or record an explanation, affected versions and a condition for reconsidering any exception in the PR. Do not suppress warnings globally.

## Spec changes

Changes to `spec.md` should:

- Reference the specific section being changed (e.g., "Section 2: Structured Refusal Response").
- Include the rationale — what problem does this solve or what ambiguity does it resolve?
- Include an eval test case in `evals/` when the change introduces a new requirement or field.
- Not break existing conformance levels. A Level 2 service today should still be Level 2 after the change unless the change is intentionally raising the bar (which requires discussion).

## Eval suite conventions

- All test files live in `evals/` and follow the pattern `test-*.js`.
- Tests use a simple `test(name, fn)` / `assert(condition, message)` pattern.
- Shared validation functions live in `evals/check.js` and are exported via `module.exports`.
- No external dependencies. Keep it that way.
- Each test file runs independently: `node evals/test-refusal.js`.
- `npm test` runs all test files sequentially.

## What not to change

- Don't add npm dependencies.
- Preserve the code and prose license scopes below.
- Don't modify `spec.md` formatting conventions (MUST/SHOULD/MAY follow RFC 2119).

## License

Follow the existing [license scope](LICENSE). Code, scripts, tests and code examples, including code embedded in documents, use MIT. Specification text and documentation prose use [CC BY 4.0](LICENSE-SPEC). The [separate ClawHub distribution grant](docs/agentic-surfaces.md#clawhub-distribution-license) applies to that audit bundle only.
