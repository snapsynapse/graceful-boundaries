# OpenSSF Best Practices assessment

Reviewed December 21, 2026. Graceful Boundaries follows the spirit of the OpenSSF Best Practices passing criteria through public source history, automated tests, private vulnerability reporting and verifiable releases. This is a local self-assessment. We have not enrolled, earned a badge or established that every required criterion is met.

## Decision for sunset

Keep the project Inactive and the evidence accessible. Prioritize work that helps people use the released checker, report a problem or understand who will respond. A badge application can wait until a maintainer is ready to attest to the operating practices. The [Scorecard disposition record](2026-11-08/code-scanning-dispositions.md) tracks alert #5 separately. The local assessment did not change the registry. The maintainer subsequently closed #5 as “won't fix” without enrolling. The matrix below preserves the original review.

The original recommendations follow. See [local follow-up](#local-follow-up-on-december-21) for what changed before delivery.

| Priority | Proposed work | Completion evidence |
|---|---|---|
| Before final delivery | Decide who monitors private reports and what happens to confirmed issues. Reconcile any pending disclosures privately. Decide whether to ship the local display fix or explicitly retain 1.5.8 with a documented limitation. | A named reporting route and an honest support policy. If releasing, verify the actual package, Action and advisory status separately. A local test run cannot update an installed checker. |
| Before publishing the sunset notice | Put ordinary feedback, contribution and private reporting links together on the site and in the README. Correct the contributor guide’s blanket CC BY statement to reflect the existing distinction between MIT code and CC BY prose. Retain the separate ClawHub grant. | Check the links on the deployed page and compare the contributor instructions with both license files. Avoid a new license grant or retroactive change. |
| Before the next checker release | Enable strict mode in the shipped CommonJS entry points or adopt a documented equivalent. Make the response to warnings explicit. Add an offline test for the optional cloaking check. Extend the test policy to major code changes. | Run the full suite and packaged CLI. Confirm the HTML and Markdown requests, result handling and failure behavior with stubbed responses. Recheck guide pins whenever the checker changes. |
| Before relying on the validation workflow | Retire the obsolete requirement to preserve a live Siteline Level 4 result in [INTENT](../../INTENT.md#admission-criteria-for-changes). Keep dated observations. Use an offline fixture for a positive result and label the retired endpoint as a negative check. | A known-good fixture passes. The retired service cannot silently count as successful adoption. The [workflow](../../.github/workflows/adopter-revalidation.yml) on main still has its weekly trigger until the local change lands. |
| If the examples remain advertised as ready to use | Exercise the FastAPI example in an isolated Python environment or qualify the runtime claim. | Retain a dated runtime result or state the static-only limitation beside the example. Keep the core Node suite dependency-free. |

Do not add a dependency just to earn fuzzing credit, introduce a daily schedule just for a suggestion, or promise a response deadline without an owner. A decision to stop feature work is compatible with responding to significant problems. If no one will monitor them, say so and treat maintenance as unmet.

## Local follow-up on December 21

The original assessment precedes the local changes below. Publication and hosted verification remain separate. No badge score is inferred.

| Original finding | Local outcome | Remaining verification |
|---|---|---|
| `interact` | Added bug, contribution and private reporting links to the homepage and README. The suite checks both sets of links. | Verify rendered links on the deployed site. |
| `warnings`, `warnings_fixed`, `warnings_strict` | Both CommonJS entry points enable strict mode. The candidate CI job treats Node deprecations as errors. The [contributor policy](../../CONTRIBUTING.md#tests-and-warnings) requires review and justification of exceptions. | Inspect the actual PR run and any warnings under CI’s Node version. Strict mode does not establish that every possible lint check runs. |
| `tests_documented_added` and license scope | The contributor guide and PR template now call for tests on code changes. The guide distinguishes MIT code and CC BY prose. | Preserve the existing license files and separate ClawHub grant. |
| `test_most` | New tests exercise the content comparison with both representations, divergent content, a failed request and the default opt-out. V8 observed 90 of 92 checker function ranges in the revised Node suite, including `checkContentCloaking`. The separate [FastAPI tests](../../examples/middleware/fastapi/test_runtime.py) ran in process. | Function counts do not settle branch or input coverage. Verify the production proxy and shared counters in the adopting service. |
| Retired reference | The offline fixture replaces live positive validation. The manual retirement check requires the observed Level 0 and both expected HTTP statuses. | Verify the deployed workflow after delivery. Never count this negative result as adoption. |

[Local verification and release decisions](../maintenance.md#local-sunset-checks) record the verification scope. Developer knowledge, private response history and future support remain owner questions. A report channel alone cannot establish those facts.

## Original findings at a glance

| OpenSSF category | Supported | Gap | Unverified | N/A | Total |
|---|---:|---:|---:|---:|---:|
| MUST | 26 | 2 | 12 | 3 | 43 |
| SHOULD | 6 | 0 | 4 | 0 | 10 |
| SUGGESTED | 9 | 1 | 3 | 1 | 14 |
| Total | 41 | 3 | 19 | 4 | 67 |

The three gap rows describe two underlying issues. The warning policy appears twice, once as a minimum requirement and once as a stricter suggestion. The licensing inconsistency and retired reference are additional practical findings. The totals are an evidence inventory, not a badge score.

**Supported** means the cited evidence supports the practice in the reviewed scope. **Gap** means a specific missing practice was observed. **Unverified** includes partial evidence, absent samples and questions only the maintainer can answer. **N/A** requires an allowed exclusion and a stated reason. The [official assessment rules](https://bestpractices.dev/en/criteria_discussion) require satisfactory answers for mandatory criteria, explanations for unmet recommendations and consideration of suggestions. These local labels do not substitute for those answers.

## Scope and evidence

- Reviewed the original OpenSSF passing tier, using [the criteria file](https://github.com/ossf/best-practices-badge/blob/a223f3175d8c23195657b74d413fa2710b02830c/criteria/criteria.yml) and [English explanations](https://github.com/ossf/best-practices-badge/blob/a223f3175d8c23195657b74d413fa2710b02830c/config/locales/en.yml) at `a223f3175d8c`. Each identifier below appears once. See also the [published passing criteria](https://bestpractices.dev/en/criteria/0?details=true). Higher tiers and the separate OSPS Baseline are outside scope.
- Published evidence covers [main at 79f9396](https://github.com/snapsynapse/graceful-boundaries/tree/79f9396958165e65dc469f7859f0f58cf5323522), [release 1.5.8](https://github.com/snapsynapse/graceful-boundaries/releases/tag/v1.5.8) at `4d26d00`, npm, the public homepage and GitHub settings. Security and issue counts are dated observations. Private report contents, mailbox history, developer attestations and live credential validation are excluded.
- The local sunset branch contains proposed documentation, manual adopter checks and a display conversion repair. [Repair evidence](../maintenance.md#local-checker-verification-on-2026-12-21) records five extended seeds. The published checker predates the repair. The [adoption ledger](../../docs/adoption-evidence.md) explains the retired service and the current Level 0 observation.
- The local suite passed 335 tests with no skips under Node 26.15.1. With `NODE_V8_COVERAGE` enabled, 89 of 92 function ranges reported for `evals/check.js` and one of two for `bin/cli.js` executed. Counts group V8 records by file, start, end and function name across the suite. They include anonymous functions and module wrappers. The checker’s `checkContentCloaking` did not execute, although the argument parser and containment logic have tests. This is neither branch coverage nor a Python runtime check.
- For any later formal review, confirm who responds to significant reports, reconcile the full private intake history, and have a primary developer review the two knowledge criteria. The 14-day initial response test concerns reports received over six months. The 60-day remediation test concerns publicly known medium-or-higher issues and requires a released fix. A draft, a local patch and the absence of open alerts do not settle those questions.

## Original criterion evidence

### Basics

| Criterion | Category | Finding | Evidence or limitation |
|---|---|---|---|
| `description_good` | MUST | Supported | The [homepage](https://gracefulboundaries.dev) and [README](../../README.md) explain the service limits problem and the checker. |
| `interact` | MUST | Gap | The homepage links to GitHub and shows a checker invocation. It gives no clear route to ordinary bug reports, feature requests or contribution instructions. |
| `contribution` | MUST | Supported | [CONTRIBUTING.md](../../CONTRIBUTING.md) describes forks, branches, validation and pull requests. |
| `contribution_requirements` | SHOULD | Supported | The contributor guide and [PR template](../../.github/PULL_REQUEST_TEMPLATE.md) describe acceptable spec changes, tests and review evidence. |
| `floss_license` | MUST | Supported | [LICENSE](../../LICENSE) explicitly covers software, scripts, tests and embedded code under MIT. [LICENSE-SPEC](../../LICENSE-SPEC) covers prose. The conflicting contribution notice needs correction. |
| `floss_license_osi` | SUGGESTED | Supported | MIT is the stated [software license](https://opensource.org/license/mit). This finding excludes prose and the separate ClawHub redistribution terms. |
| `license_location` | MUST | Supported | Both license files are at the repository root and present in the 1.5.8 npm tarball. |
| `documentation_basics` | MUST | Supported | The README covers installation, invocation, errors, CI and untrusted responses. The local draft corrects the obsolete live example. |
| `documentation_interface` | MUST | Supported | The README, [conformance guide](../../CONFORMANCE.md), [specification](../../spec.md) and [Action metadata](../../action.yml) document inputs, results, levels and exit behavior. |
| `sites_https` | MUST | Supported | HTTPS worked for the homepage, GitHub release files and npm tarball. The ClawHub listing is also served over HTTPS. |
| `discussion` | MUST | Supported | Public [issues](https://github.com/snapsynapse/graceful-boundaries/issues) and [PRs](https://github.com/snapsynapse/graceful-boundaries/pulls) are searchable and linkable. GitHub Discussions is optional. |
| `english` | SHOULD | Supported | The documentation, contribution process and issue templates use English. |
| `maintained` | MUST | Unverified | Recent fixes and private reporting show activity. The [Inactive policy](../../INTENT.md) leaves maintenance discretionary. Confirm who will monitor and respond to significant reports during sunset. |

### Change Control

| Criterion | Category | Finding | Evidence or limitation |
|---|---|---|---|
| `repo_public` | MUST | Supported | The [source repository](https://github.com/snapsynapse/graceful-boundaries) was public and unarchived at review. |
| `repo_track` | MUST | Supported | Git records authors, dates and diffs. See the [history](https://github.com/snapsynapse/graceful-boundaries/commits/main/). |
| `repo_interim` | MUST | Supported | [PR #25](https://github.com/snapsynapse/graceful-boundaries/pull/25) and [PR #28](https://github.com/snapsynapse/graceful-boundaries/pull/28) preserve work between releases. |
| `repo_distributed` | SUGGESTED | Supported | The repository uses Git. |
| `version_unique` | MUST | Supported | The 16 GitHub releases have distinct version tags. The moving v1 Action alias is excluded. |
| `version_semver` | SUGGESTED | Supported | The versioned releases from 1.0.0 through 1.5.8 use three-part numeric versions. |
| `version_tags` | SUGGESTED | Supported | Local version tags match the [release list](https://github.com/snapsynapse/graceful-boundaries/releases). The latest tag resolves to the recorded release commit. |
| `release_notes` | MUST | Supported | All 16 release descriptions contain text. The [changelog](../../CHANGELOG.md) and sampled notes summarize changes. Old moving-tag statements need the qualification in [maintenance](../maintenance.md). |
| `release_notes_vulns` | MUST | Unverified | 1.5.8 describes security fixes. No CVE or GHSA identifiers surfaced in the 16 descriptions. Establish which identifiers, if any, were public and assigned at each release before claiming completeness or N/A. |

### Reporting

| Criterion | Category | Finding | Evidence or limitation |
|---|---|---|---|
| `report_process` | MUST | Supported | [Bug report template](../../.github/ISSUE_TEMPLATE/bug_report.md) and [issue submission](https://github.com/snapsynapse/graceful-boundaries/issues/new/choose) are available. |
| `report_tracker` | SHOULD | Supported | GitHub Issues is enabled and has separate bug and enhancement templates. |
| `report_responses` | MUST | Unverified | All 34 entries returned by the repository issues API were PRs. There is no ordinary issue sample for the 2–12 month window. Do not infer a response rate from an empty queue. |
| `enhancement_responses` | SHOULD | Unverified | No qualifying enhancement requests were visible in that window. If feature work ends, document the decision as the explanation for declining new requests. |
| `report_archive` | MUST | Supported | The [public tracker](https://github.com/snapsynapse/graceful-boundaries/issues?q=is%3Aissue) provides searchable open and closed records. Confidential reporting belongs elsewhere. |
| `vulnerability_report_process` | MUST | Supported | [SECURITY.md](../../SECURITY.md) and the [served security contact](https://gracefulboundaries.dev/.well-known/security.txt) describe reporting. The served file matched the checkout and expires 2027-09-22 UTC. |
| `vulnerability_report_private` | MUST | Supported | GitHub confirmed private reporting enabled. The policy links to the [private submission form](https://github.com/snapsynapse/graceful-boundaries/security/advisories/new). Email is a fallback. |
| `vulnerability_report_response` | MUST | Unverified | Check the previous six months across private GitHub reports and security mail for initial responses within 14 days. Only use N/A if there were no reports. No private correspondence was assessed. |

### Quality

| Criterion | Category | Finding | Evidence or limitation |
|---|---|---|---|
| `build` | MUST | N/A | The CLI and checker run from source without a compilation or build step. Packaging and generated documents are separately tested. |
| `build_common_tools` | SUGGESTED | Supported | Node, npm and the repository scripts handle the optional packaging steps. |
| `build_floss_tools` | SHOULD | Supported | Local assembly and verification use open-source tools including Node, npm and standard archive utilities. Hosted publication is separate. |
| `test` | MUST | Supported | The [MIT-licensed suite](../../evals/) is public. The contributor guide and [CI](../../.github/workflows/test.yml) document how to run it. |
| `test_invocation` | SHOULD | Supported | The standard npm test command runs the suite. |
| `test_most` | SUGGESTED | Unverified | Local V8 coverage observed most checker functions. Branch coverage, input coverage and FastAPI runtime behavior remain unmeasured. See the coverage note above. |
| `test_continuous_integration` | SUGGESTED | Supported | The Tests workflow runs on push and PR. The default branch requires the strict test check. |
| `test_policy` | MUST | Supported | [INTENT](../../INTENT.md) requires test updates with admitted changes, and the PR checklist requires tests for new spec requirements. Extend the explicit wording to checker features. |
| `tests_are_added` | MUST | Supported | PRs #25 and #28 added corresponding tests. The local repair extended the display regression test. |
| `tests_documented_added` | SUGGESTED | Unverified | The contribution instructions cover new fields and requirements. They do not clearly cover substantial checker, CLI or middleware changes. |
| `warnings` | MUST | Gap | No explicit strict mode, dedicated lint check or equivalent warning policy was found for the shipped CommonJS checker and CLI. Strict mode in search scripts does not cover those files. |
| `warnings_fixed` | MUST | Unverified | No maintained baseline of quality warnings or documented exceptions for the shipped JavaScript was found. The test log alone is insufficient. |
| `warnings_strict` | SUGGESTED | Gap | No documented choice of strict warning settings for the main deliverables. Revisit with the basic warning check. |

### Security

| Criterion | Category | Finding | Evidence or limitation |
|---|---|---|---|
| `know_secure_design` | MUST | Unverified | The [threat model](../../SECURITY-AUDIT.md) gives design evidence. A primary developer still needs to confirm familiarity with the full set of secure design principles. |
| `know_common_errors` | MUST | Unverified | Regression tests and the audit document common failure modes. They cannot attest to a primary developer’s knowledge of the relevant mistakes and mitigations. |
| `crypto_published` | MUST | Supported | The checker delegates HTTPS to the platform. The [bundle builder](../../scripts/build-clawhub-package.mjs) uses SHA-256 via Node. No project-specific cryptographic protocol was found. |
| `crypto_call` | SHOULD | Supported | The inspected paths use platform networking and Node crypto APIs. |
| `crypto_floss` | MUST | Supported | Node and its open-source crypto stack can implement those operations. Consumers can verify the release signature with OpenSSH. |
| `crypto_keylength` | MUST | Unverified | The project controls the bundle hash. Effective TLS key sizes and configuration limits depend on the runtime and peer. No fleet-wide claim is supported. |
| `crypto_working` | MUST | Unverified | No custom cipher selection was found in the inspected paths. The defaults of all supported runtimes and endpoints were not assessed. |
| `crypto_weaknesses` | SHOULD | Unverified | The release verification path uses SHA-256. We did not verify the complete transport policy across supported environments. |
| `crypto_pfs` | SHOULD | Unverified | TLS session properties depend on runtime and peer negotiation. No project-level requirement or verification was found. |
| `crypto_password_storage` | MUST | N/A | The software has no external user password store. |
| `crypto_random` | MUST | N/A | No application-level key or nonce generation was found. The repeatable test generator is used solely for test inputs. |
| `delivery_mitm` | MUST | Supported | The repository, release assets and npm registry use HTTPS. The 1.5.8 [delivery record](../maintenance.md#release-158-delivery) also documents signed checksums. |
| `delivery_unsigned` | MUST | Supported | The reviewed release path gets checksums over authenticated HTTPS. Local verification checked the signer fingerprint and asset hashes. The publish workflow separately checks archive structure and compares payload files with the tag. |
| `vulnerabilities_fixed_60_days` | MUST | Unverified | No public repository advisory or matching npm advisory surfaced in the GitHub queries. Reconcile known reports, public disclosure dates, severity and actual release dates before asserting timely remediation of every qualifying public issue. |
| `vulnerabilities_critical_fixed` | SHOULD | Unverified | No confirmed critical incident timeline was available to measure turnaround. |
| `no_leaked_credentials` | MUST | Unverified | GitHub reported secret scanning and push protection enabled with zero open alerts. Validity checks and non-provider patterns were disabled. These observations do not rule out a valid exposed credential. |

### Analysis

| Criterion | Category | Finding | Evidence or limitation |
|---|---|---|---|
| `static_analysis` | MUST | Supported | [CodeQL](https://github.com/snapsynapse/graceful-boundaries/actions/runs/47280083386) completed on the 1.5.8 release commit before publication. The observed scope was JavaScript and Actions. No claim covers all earlier versions or the Python example. |
| `static_analysis_common_vulnerabilities` | SUGGESTED | Supported | [Alert history](2026-11-08/code-scanning-dispositions.md) records CodeQL findings involving parsing and sanitization. The [workflow](../../.github/workflows/codeql.yml) analyzes both JavaScript and Actions. |
| `static_analysis_fixed` | MUST | Supported | For the reviewed CodeQL set, GitHub showed #6–13 fixed the day they opened and #14–15 dismissed with documented test-only reasoning. No CodeQL alert remained open. |
| `static_analysis_often` | SUGGESTED | Unverified | The workflow covers pushes to main, PRs targeting main and a weekly schedule. No evidence of every commit on every branch or a daily scan. More scheduling has low value during sunset. |
| `dynamic_analysis` | SUGGESTED | Supported | The [seeded harness](../../evals/test-security.js) varies parser inputs. [Release tests](https://github.com/snapsynapse/graceful-boundaries/actions/runs/47280083260) ran before publication. The later five-seed run is local evidence only. |
| `dynamic_analysis_unsafe` | SUGGESTED | N/A | No project-authored memory-unsafe native code was found in the distributed checker or examples. Runtime internals are outside this assessment. |
| `dynamic_analysis_enable_assertions` | SUGGESTED | Supported | Tests assert time budgets, output escaping, probe origin and regression behavior during generated runs. |
| `dynamic_analysis_fixed` | MUST | Unverified | The original parser crashes were repaired. The newly discovered display failure is fixed locally. No exploitable severity or released correction was established for that failure. |
