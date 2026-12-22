# Graceful Boundaries maintenance record

## December 21, 2026 merge and distribution check

[PR #35](https://github.com/snapsynapse/graceful-boundaries/pull/35) merged as [0bd3296](https://github.com/snapsynapse/graceful-boundaries/commit/0bd32963df61d75ab98dfd98beecff2a17de16c5). Pages deployed that commit. Tests, both CodeQL analyses and Scorecard passed. The Pages build reported a Node 20 deprecation warning for its managed upload step. The repository retirement workflow uses a separate pinned action.

The [final scheduled observation](../docs/adoption-evidence.md#december-21-2026-check) returned Level 0. The default branch now has the manual retirement check. At this checkpoint the site described 1.5.9, GitHub Releases and npm were at 1.5.8, the moving Action tag pointed to 1.5.8 and ClawHub listed 1.5.7. A site update does not publish a package.

The five local assets rebuilt from the merge passed the publisher checks. Any subsequent README or conformance guide edit changes the npm payload. An audit skill edit changes the ClawHub ZIP. Rebuild both from the actual delivery commit and sign a new checksum inventory before release.

## Local preparation of the final 1.5.9 patch

Prepared on December 21, 2026, on `codex/sunset-preparation` from `79f9396`. The version date is the preparation date. Check the [delivery steps](#conditional-final-patch-plan) and actual provider state before publishing. The prior 1.5.8 delivery record remains authoritative for that version. The patch does not change when the origin restrictions first shipped.

The local release review covers the 342-test Node suite, standalone FastAPI checks, offline search, GuideCheck 2.0.0, citation validation, regenerated text, skill hashes, packaged consumer and signed-manifest tests. Verify CI, final commit identity, registry configuration, release assets and live delivery separately. A changed release commit requires a fresh ClawHub manifest and signed inventory.

## Sunset preparation on 2026-12-21

The project is [Inactive](../INTENT.md). Preserve access to 1.5.8 and the public domain. No new feature, release, registry submission, archive operation or outreach is scheduled. The [roadmap](../docs/roadmap.md) preserves the criteria for reconsidering proposals. Historical entries below describe their own dates.

### Distribution before PR #35

- The [1.5.8 release](https://github.com/snapsynapse/graceful-boundaries/releases/tag/v1.5.8), npm latest and the Action agree. Both remote tags `v1` and `v1.5.8` resolved to `4d26d0050f79f525f7247d2feef3ee2b3ed4a68e`. Pin that commit in CI. The npm tarball matched the downloaded GitHub release tarball byte for byte.
- The downloaded checksum signature matched the recorded signing key fingerprint and all three files passed SHA-256 verification. The audit ZIP contains only `SKILL.md` and a derived MIT-0 `MANIFEST.yaml` naming the release commit. Use that file for the current skill. ClawHub still listed 1.5.7 as “Clawhub”.
- The checker limits requests, total runtime, probe count and body size in 1.5.8. [Threat T-1](../SECURITY-AUDIT.md#t-1-the-checker-as-a-client-of-an-untrusted-service) covers hostile responses. The seeded parser tests, regression cases and linear HTML scan shipped. No further spec change is needed for that handoff.
- [Siteline evidence](../docs/adoption-evidence.md) adds six scheduled reports after November 2. The proposed manual workflow checks the documented retirement response, retains diagnostic evidence for 90 days and fails on unexpected results. The positive Level 4 gate runs against an offline fixture. The scheduled trigger remained active until the merge. The final run is recorded above. Keep Tests, CodeQL, Scorecard, Dependabot and private vulnerability reporting in place. GitHub confirmed the strict test check, PR requirement, SHA pinning, automated security updates and private reporting.

### Local checker verification on 2026-12-21

The default suite passed on the original checker, but extended runs with seeds `20261221`, `413209`, `901873`, `6007723` and `12903481` each stopped at a string conversion exception in the exported display helper. The focused regression reproduced the failure before the fix. No failure through the CLI or a deployed service was established.

With the local fallback in place, each seed passed all 56 security tests on Node.js 26.15.1 without skips. At 5,000 cases per target across 19 targets and five seeds, all 475,000 generated parser cases completed. This is local test evidence. The published 1.5.8 release is unchanged. The [live comparison](../docs/adoption-evidence.md) returned Level 0 with both checkers after Siteline retired.

### Local sunset checks

On December 21, 2026, the local changes based on `79f9396` passed all 340 Node tests with deprecations treated as errors and no skips on Node 26.15.1. The five seeds above each passed all 59 security tests after strict mode was added. The separate in-process Python suite passed three tests using Python 3.13.9, FastAPI 0.168.4 and HTTPX 0.29.0. It checks discovery, headers, multiple counters, refusals, isolated callers, expiry and eviction.

The local tarball passed the structural check. All 11 installed files matched the working tree. The installed CLI reported passive Level 4 with matching HTML and Markdown from the fixture, and the helper regression passed. This was an offline rehearsal with the existing version metadata. Never publish that tarball. The live Siteline check returned Level 0 with the expected 410 and 404 responses. The scheduled workflow remains on main until delivery.

The [OpenSSF follow-up](trust/openssf-passing-2026-12-21.md#local-follow-up-on-december-21) distinguishes local repairs from the original assessment. GitHub confirmed both Scorecard dismissals and no remaining open code-scanning alerts. Advisory publication is a separate owner decision.

### Local defensive follow-up on 2026-12-21

The proposed npm workflow now authenticates the checksum manifest before reading its hashes or extracting the tarball. Its inline OpenSSH verifier pins the publisher public key matching the already recorded fingerprint `SHA256:e01ClOG6x4+h/LA0nobyQrQpCRrAYmFSIF2DmLR93pM`. A read-only check of the publisher's GitHub signing-key list matched that key on December 21. No private key or global signer configuration was accessed. Inline verification needs no new script in an older tag; the workflow's existing release prerequisites still apply. Key rotation needs a reviewed pin update.

The two added regressions verify the exact public 1.5.8 signed manifest and reject altered content, missing or malformed signatures, a different namespace and a mismatched fingerprint. The fixtures are marked `-text` to preserve signed bytes. The complete Node suite passed all 342 tests on Node 26.15.1 with loopback enabled and no skips; OpenSSH was 10.5p1. `npm run search` and `git diff --check` passed. The [test prerequisites](../CONTRIBUTING.md#getting-started) now name Bash, tar and OpenSSH signature verification. The existing checker, package metadata and guide 2.0.8 bytes were retained, including their execution pins.

Public security guidance preserves 1.5.8 as the first release with request-steering protections and explains that same-origin confinement is not network isolation. The Express and FastAPI examples now specify that proxy trust must be limited to controlled addresses or topology. These are defensive usage clarifications, not new conformance requirements. The published checker, release assets and workflows are unchanged. Delivery, hosted verification, support ownership, disclosure and account settings remain separate decisions.

### Conditional final patch plan

The next available patch observed on December 21 was 1.5.9. GitHub and npm were at 1.5.8 and ClawHub at 1.5.7. No tag or upload is authorized by this plan.

1. Confirm the final scope, release date, npm publisher controls, available disk space and unused version on all three providers. Resolve disclosure decisions privately. Preserve 1.5.8 as the first release with the origin checks.
2. Prepare the version surfaces and the dated changelog together using the [release checklist](../RELEASE_CHECKLIST.md). Include `docs/citation.md`, CLI examples and embedded dates. Update both execution pins and guide copies, propagate the guide digest, regenerate `llms-full.txt` and verify both skill hashes. Pin the preferred citation to the commit containing the final specification in a follow-up commit. Do not invent a future release SHA for the Action example.
3. Repeat all local checks on the actual versioned files. Verify the page visually, inspect the exact signed commit and proposed PR, then verify Tests, CodeQL and the required branch checks. Merging to main publishes the root Pages site. Verify the merged commit, deployment, Scorecard, served bytes and production search before tagging.
4. Build clean assets from that commit. Verify the signed annotated tag, sign the checksum inventory, upload the five files to a draft release titled Graceful Boundaries 1.5.9, and re-download and verify them before publishing. Immutable releases lock the assets and associated tag.
5. Approve the npm environment only for the verified publish job. Compare registry bytes, provenance and a clean install. Publish the audited ZIP directly as 1.5.9 if authorized. No intermediate ClawHub release is needed. Move the signed `v1` Action alias only with explicit approval. Keep the earlier full SHA usable. Record the actual delivered versions and any failed stage.
6. If a check fails, stop before the next external change. Re-read provider state before retrying. An immutable artifact error needs a new patch. A website regression needs a reviewed revert or correction. Do not silently reuse a version.

### Maintainer decisions

| Topic | Evidence and next action |
|---|---|
| Security | Review the [Scorecard decisions](trust/2026-11-08/code-scanning-dispositions.md) independently of security advisories. Check private advisories before opening or publishing anything. Keep disclosure decisions private until authorized. |
| Package controls | Trusted publishing delivered 1.5.8. Verify npm access requires two-factor authentication and disallows tokens. Review whether stage publish permission is needed. Neither setting follows from the successful publish. |
| Remaining coverage | The Node suite checks FastAPI statically. Run the separate [Python tests](../examples/middleware/fastapi/README.md#runtime-tests) to verify example behavior. Reconfirm reporting routes before the security contact expires on 2027-09-22. |
| ClawHub | If staying at 1.5.8, reverify its signed ZIP before any authorized upload. If releasing a final patch, use that release’s verified ZIP instead. Use the [release checklist](../RELEASE_CHECKLIST.md), slug `graceful-boundaries` and display name `graceful-boundaries-audit`. Check version, both file hashes, generated card and scan. Do not rebuild from main. |
| Release descriptions | Both hosted notes describe the pointer before its move. If edited, date the correction. After 1.5.7, `v1` moved to `4c02aa8`. After 1.5.8, it moved to `4d26d00`. Preserve tags, assets and npm versions. |
| Pages | The maintainer owns the temporary root exception proposal in INTENT. The portfolio scanner flags root publication. Live requests for both the README and INTENT returned HTTP 200. Crawler exclusions cannot hide files. A curated deployment requires a separate decision. |

### Delivery and recovery

GitHub Pages publishes the root of `main`. A merge deploys the site and changes the live workflow. Before merging, check the exact PR commit, render the local page, and verify that only manual retirement checks are enabled in the candidate. After delivery, confirm Tests, CodeQL, Scorecard and Pages on the merged commit, compare published bytes and run `npm run search:production`. Follow the [search ledger](search-indexing.md) without resubmitting accepted requests. A live check of the existing site on December 21 found one sitemap page and zero defects or infrastructure failures.

Do not point Pages at the current `docs/` directory. For a future migration, stage the full site first. Preserve the custom domain, landing page, images, badges, spec, schemas, both assistant guide URLs, security contact, robots, sitemap, both llms files and `/docs/agentic-surfaces.md`. Check content types, excluded paths and rendering. Keep the last working root tree available to restore if routes fail. Preserve the npm sources separately from the publication tree.

### Queue reconciliation

| Source | Outcome |
|---|---|
| November 8 release follow-up | Release 1.5.8, signed pointer, trusted publishing, guide pins and checker protections delivered. Registry, account and hosted copy decisions are above. Optional release helpers are deferred. |
| November 25 teaching review | Consolidated the CI example, qualified timing and retry claims, and removed a workstation-specific path. The local level tutorial, recorded walkthroughs, draft introduction and documentation regrouping remain deferred. |
| December 10 standards review | PR #32 merged. README, INTENT and portfolio status agree on Inactive. Root publication remains a separate decision. |
| December 13 maintenance review | Transferred evidence, manual verification procedure, distribution and support boundaries here and to the adoption ledger. Updated the builder command and manifest. Provider actions require separate approval. |

At the opening check, `main` matched `origin/main` at `79f9396` after a fast-forward. Tests, CodeQL, Scorecard and Pages passed there. Both local topic branches, `chore/repostatus-badge` at `aedf71b` and `codex/security-closeout` at `e462e30`, were already merged. Neither held unique work. There were no stashes, linked worktrees, local-only commits, open PRs or ordinary issues. This baseline excludes subsequent local edits.

## Baseline and local preparation

The preparation started from clean `main` at `fc2d2e20cd04056fa1cb18ec394155722bc8310c`, also the public `main` at that checkpoint and the v1.5.4 release commit. GitHub, npm, ClawHub, and the live specification were independently checked at version 1.5.4. ClawHub reported six versions and MIT-0 for its latest artifact. At that checkpoint, the release commit, annotated `v1.5.4`, and moving `v1` tag were unsigned. Versioned historical release objects remain unchanged.

The maintainer authorized the recommended local work and subsequently signed commit, branch push, and PR delivery on 2026-09-07. The local maintenance checkpoint kept changes under `CHANGELOG.md` `Unreleased`, provisionally targeting 1.5.5. At the local validation checkpoint, no version bump, commit, push, GitHub configuration change, tag movement, registry upload, DOI publication, or deployment had occurred. That checkpoint authorized commit/push/PR delivery. The subsequent release authorization is recorded below; GitHub settings remain a separate follow-up.

| Work | Local disposition | Remaining delivery condition |
|---|---|---|
| ClawHub producer | Generates exactly `SKILL.md` and `MANIFEST.yaml`; stale card/builder inputs are removed and regression-tested | Rebuild from the approved release commit; verify actual registry upload and generated card |
| License correction | Already accepted MIT-0 consumer grant is documented, with canonical CC-BY-4.0 text / MIT code origin metadata | Confirm registry metadata matches at publication; preserve the historical 1.5.4 changelog |
| Actions runtime | Both workflows use verified current action release SHAs and Node 24; token permissions and credential persistence are explicit | Exact-candidate GitHub runs and annotations must confirm runtime warnings are gone |
| npm metadata | `repository.url` matches npm's normalized form; package inventory remains 11 intended files | Repack and smoke the final versioned release candidate |
| Signing prerequisite | Global SSH commit/tag signing is enabled, and the configured public key matches a GitHub-registered signing key | Verify actual future delivery objects using [release procedures](../RELEASE_CHECKLIST.md); configuration is not a signature |
| Scorecard | Local checks and authenticated read-only settings review are captured in the [trust review](trust/scorecard-review.md) | Approve any proposed settings/workflow changes, then verify hosted results against the delivered commit |
| Citation | Schema-valid CFF cites the specification at its immutable released source; organizational author follows existing project metadata | Deliver to default branch and verify GitHub citation rendering; see [archive decisions](../docs/citation.md) |
| Adoption | [Evidence ledger](../docs/adoption-evidence.md) and [benchmark design](../docs/benchmark.md) now define the next work | Collect implementation reports; select runtime/model/budget before paid benchmark execution |

## Validation evidence

- Full suite: 270 tests passed on Node 26.7.0 and on the checksum-verified official Node 24.20.0 runtime used to check CI compatibility.
- Offline search contract: one canonical HTML sitemap target, zero defects.
- ClawHub build: exact two-file inventory; generated manifest reports `source_state: working-tree`, which is review evidence rather than a publishable commit artifact.
- npm dry-run: 11 intended package files; a tarball installed into a clean temporary consumer. Usage and invalid-argument handling passed with the normalized metadata intact. The CLI has no dedicated `--help` success contract; missing-URL usage returns exit 1.
- Packed consumer on Node 24.20.0 checked Siteline at `2026-09-07T06:29:50.489Z`: passive Level 4, discovery present and well formed, proactive headers observed. Refusal format was not observed. This is one service assessment, not another adopter.
- Live production search contract: one page, zero defects, zero infrastructure failures. This checkpoint is evidence about the then-current 1.5.4 deployment, not deployment of these changes.
- Official actionlint 1.7.12 validated both workflows. The binary was verified against the release's SHA-256 digest. ShellCheck was not available, so its optional integration was disabled.
- Official `cffconvert` validated CFF 1.2.0. Root and preferred-citation versions/dates are included in repository release-consistency checks.
- Read-only second-agent review found no actionable maintenance-patch defects; it was a review of the visible candidate, not a blind independent position.

Temporary raw package and runtime evidence is under ignored `build/maintenance-*` paths. The durable Scorecard/settings evidence is under `ops/trust/2026-09-07/`. Re-run local gates after any candidate changes; hosted acceptance and signing remain separate evidence.

## Release 1.5.5 authorization

PR #6 was merged as `371efe658487f6b1b4dbd90ef33d8e445b618c6f`. The maintainer then authorized SemVer propagation, documentation/web/agentic updates, tagging, packages, and release publication on 2026-09-07. Version 1.5.5 is selected as a maintenance patch. Delivery includes signed versioned and stable `v1` tags, GitHub Release, npm, ClawHub, and Pages verification. GitHub settings, DOI publication, and paid benchmark execution remain separate. Provider completion evidence is recorded in the release and `build/release-state-1.5.5.json`; authorization alone does not establish publication.

## Release 1.5.6 delivery

A Moonshots presentation-readiness assessment on 2026-09-23 found that the checker reported invalid or unreachable targets as Level 0 with discovery advice, that next-step example paths did not exist in npm installs, and that the landing page overflowed a 390px viewport and attributed unserved fields to Siteline. The maintainer authorized the site corrections, a 1.5.6 patch release, signed tags, GitHub Release, npm and ClawHub publication, and the `v1` move on 2026-09-23.

- Site corrections: `f6a42ee` (Siteline examples, estimate labels, README drift) and `f4b82b3` (grid overflow), both GitHub-verified and deployed; live width 375px at a 390px viewport.
- Release: PR #8 merged as `e9664e8ada877bf0e0571fb186a5cf0f5f44e2dc`; 274 tests; Tests and Pages passed on the exact commit with no action-runtime warnings.
- Tags: signed `v1.5.6` object `05b7d4e0634e2ecca97406cc6f485d0f2e2fda3e`; `v1` moved from object `88104401e9cb26ff8d35d23ac0138ee956c19d8b` (`e2d4f4b`) to `0441b8c2ce9b2b7321f61e8dbb798531600a1d18` (`e9664e8`). GitHub reports both valid.
- Assets: `SHA256SUMS` and its detached SSH signature cover the npm tarball, the ClawHub ZIP, and `spec.md`; the local signature verified against the registered key `SHA256:e01ClOG6x4+h/LA0nobyQrQpCRrAYmFSIF2DmLR93pM`.
- Assistant guide 1.1.2 changes applicability only; GuideCheck reference verifier 0.3.0 reports Level 3, 0 blocking findings, 0 warnings.
- npm: 1.5.6 published by the maintainer (2FA) and `latest`; registry integrity equals the signed release tarball. A fresh `npx` install returns exit 0 for Siteline (Level 4) and google.com, 1 for an invalid URL, and 3 for an unreachable host with no level.
- ClawHub: 1.5.6 public and `latest` under MIT-0 (eight versions), published with CLI 0.23.3, which sends the publisher's standing MIT-0 acceptance with each publish. Uploaded file hashes match the release bundle. The provider security scan reports clean (LLM verdict benign, no warnings); the 1.5.5 warning about internal network targets did not recur. Registry snapshot: ignored `build/clawhub-registry-1.5.6.json`.
- Hosted assessment: a Siteline scan of https://gracefulboundaries.dev/ (scanner 2.1.1, rubric 2.4.0) scored all SNAP pillars 100 and capped the grade at C on agentic-enablement resources (5/16). Both candidate follow-ups shipped in `6cf94d3` (RFC 9116 `security.txt` and generated `llms-full.txt`, both live and byte-identical); a same-day rescan returned the cached 02:03Z result, so confirm the enablement change with a scan after 2026-09-25T00:00Z. Do not add unrelated surfaces to raise the grade.
- Enablement rescan: a fresh Siteline scan at `2026-11-09T02:56:56Z` (scanner 2.1.2, rubric 2.4.0, result `gracefulboundaries-dev-v2-0764daf912f5fa26ae3764ce-20261109`) confirmed both surfaces: `securityTxt` and `llmsFullTxt` each scored 2, raising agentic-enablement quality from 5/16 to 7/16. All SNAP pillars remain 100 (raw score 100); the grade stays C (77) under the enablement cap. The zero-scored resources (feed, `agents.json`, MCP discovery, OpenAPI, API manifest, changelog route) were not added, per the rule above. Raw report: ignored `build/siteline-scan-gracefulboundaries-2026-11-09.json`, SHA-256 `c55c04db181a4636984005ad4c1b4acf0850e59fc3ac80990c2e926e56f937ad`.
- Security reporting: GitHub private vulnerability reporting was disabled while `SECURITY.md` directed reporters to it. The maintainer authorized enabling it on 2026-09-23 (`{"enabled":true}` confirmed through the API); `security.txt` and `SECURITY.md` list it first, with security@paice.work as the fallback.

## Release 1.5.7 delivery

The maintainer authorized release preparation, then merged PR #17 and asked for the release to be tagged and packaged on 2026-11-08.

- Release commit: `4c02aa8b383371fa18cfe0ecf593315fc0824233`, the GitHub-verified merge of PR #17 (prep commit `904ac40`, citation pin `05ccb46`). Tests, CodeQL, Scorecard, and Pages passed on it; adopter revalidation of the release branch confirmed Siteline at Level 4 with the release checker.
- Tag: signed annotated `v1.5.7`, tag object `6f1c94865637d28c8617ce489e4f50aaa6b1aeed`; GitHub reports it valid.
- `v1`: the maintainer moved the stable Action pointer from tag object `0441b8c2ce9b2b7321f61e8dbb798531600a1d18` (`e9664e8`, v1.5.6) to signed tag object `ff5e90c5bdafd1845b02011ae6dae75fe6b19fc0`, targeting `4c02aa8`; GitHub reports it valid and `v1^{}` resolves to the release commit.
- GitHub Release: [v1.5.7](https://github.com/snapsynapse/graceful-boundaries/releases/tag/v1.5.7), Latest. Assets built from a clean worktree of the release commit: npm tarball (`220413d7ecb851b15f6a126eec6c5d5d062c86d0de59bd5cd4352d68b05da18a`), ClawHub ZIP with `source_state: commit` (`ec37941adf95ac5efbd42e6124cb59236fb27e5491e4dc791006152ff8c85202`), and `spec.md` (`b1f3cf1371f64b8af3f45a8458b82c95d84e7a94bfb5d9e7d8e005bd8ad98fe8`). `SHA256SUMS.sig` verifies against `SHA256:e01ClOG6x4+h/LA0nobyQrQpCRrAYmFSIF2DmLR93pM`; downloaded assets re-verified.
- Pages: the live guide, `llms.txt`, `llms-full.txt`, `index.html`, `spec.md`, and `sitemap.xml` match the release commit.
- ClawHub: the maintainer published 1.5.7 from the release ZIP with CLI 0.23.3. The registry lists 1.5.7 as `latest` under MIT-0, and both uploaded file hashes match the release bundle (`SKILL.md` `5092d2ab4ba0546854104b5503d5f6c064782296e65657961a164ce38060fab4`, `MANIFEST.yaml` `15e85f173b0aabfb3681ea8496908ab8dfda4d8e47915065ad09858416e2193b`). The provider scan reports `clean` with warnings: the LLM reviewer is benign (medium confidence) but notes that `SKILL.md` references local files absent from the audit-only bundle (`evals/check.js`, `spec.md`), and the skillspector scanner reports LOW `suspicious` with zero issues. `SKILL.md` is unchanged from 1.5.6, which scanned clean. Regression: the command omitted `--name`, so the display name changed from `graceful-boundaries-audit` to `Clawhub`; restore it with `--name` on the next publish (the release checklist now carries the full command). Candidate 1.5.8 fix for the scan note: point `SKILL.md` at `npx graceful-boundaries check` and the hosted specification URL.
- npm: the first local publish attempt returned E404 because the stored token was a granular token with 2FA bypass, which npm no longer accepts for publishing or trust changes. The maintainer chose npm trusted publishing (`.github/workflows/publish.yml`, PR #19) and replaced the local token with `npm login --auth-type=web`. The trusted publisher was created with `npm trust github` (repository `snapsynapse/graceful-boundaries`, workflow `publish.yml`, environment `npm`; npm reports permissions publish and stage publish). The GitHub `npm` environment requires the maintainer's approval and allows `v*` tags and `main`; `main` was added because `workflow_dispatch` runs from the default branch. Two dispatches failed before publishing: the first was rejected by the tag-only environment rule, the second passed every verification step and then failed because npm read `release-assets/...tgz` as GitHub shorthand (fixed with a `./` prefix in PR #20).
- npm 1.5.7: published by [run 42571151647](https://github.com/snapsynapse/graceful-boundaries/actions/runs/42571151647) on 2026-11-09 UTC and `latest`. Registry integrity `sha512-xqAnQokyyrZzmNjk9zNHOHgvk3vRjy1VNOTinzzF+CxG4hwJphaGM9nTLWwMcmCvOXVJCWg6Rw7tZr1K1kRfbA==` and shasum `53b06e7ea9f29c1a82db762147f756b638056e3a` equal the signed release tarball (SHA-256 `220413d7ecb851b15f6a126eec6c5d5d062c86d0de59bd5cd4352d68b05da18a`). SLSA v1 provenance names `.github/workflows/publish.yml` at `main` commit `44ef5c2` because the run was dispatched; the job checked out `v1.5.7` and verified every packaged file against it. Release-triggered runs will record the tag.

## Release 1.5.8 delivery

The maintainer asked for a thorough security assessment on 2026-12-03, approved the fixes (PR #28, merged as `eea360f`), approved release preparation (PR #29), and authorized publication on 2026-12-03.

- Release commit: `4d26d0050f79f525f7247d2feef3ee2b3ed4a68e`, the GitHub-verified merge of PR #29 (prep commit `2938523`, citation pin `56aef34`). Tests, CodeQL (now including the `actions` language), Scorecard, and Pages passed on it.
- Tag: signed annotated `v1.5.8`, tag object `79044a1e035d7ea549def5d71f0b6caa56c814d7`; GitHub reports it valid.
- GitHub Release: [v1.5.8](https://github.com/snapsynapse/graceful-boundaries/releases/tag/v1.5.8), Latest, created as a draft, assets uploaded, then published. Assets built from a clean worktree of the release commit: npm tarball (`14b9b17641167eaef69f3cddd968288da1adef3a0b3b1a3cf0223e3831e8f6a6`, identical to the pre-merge candidate pack; every file matches the release commit; passes `scripts/verify-release-tarball.sh`), ClawHub ZIP with `source_state: commit` (`93cabea1ae2081d13b4da4f25af67a068b63e499adfde3e1fdf27d8d1cd858b4`), and `spec.md` (`663987bc6c2268aee002c5e94fb934e24687a02a0458730746e55f341861b84e`). `SHA256SUMS.sig` verifies against `SHA256:e01ClOG6x4+h/LA0nobyQrQpCRrAYmFSIF2DmLR93pM`, the publisher's GitHub-registered signing key. The release is not immutable: the maintainer enabled release immutability after publication, so it applies from the next release.
- npm 1.5.8: published by release-triggered [run 47280294715](https://github.com/snapsynapse/graceful-boundaries/actions/runs/47280294715) after maintainer approval of the `npm` environment; the tarball check step ran in the publish job for the first time and passed. `latest` is 1.5.8. Registry integrity `sha512-uy+yX78W6t6njgQddomEaXfMxfmsxmqMpMD7ZytsXVp2EpTIL7l/ZJPqfeAbkZYHnfEiGPP+SsXjse7XcA8tnw==` and shasum `d021e85ff872c7d568f005a8b241342c0bb57f9d` equal the signed release tarball. npm publish and SLSA v1 provenance name `.github/workflows/publish.yml` at `refs/tags/v1.5.8`, commit `4d26d00` (sigstore log index 4245943). A clean consumer install from the registry reports 1.5.8 and rates https://siteline.to Level 4.
- `v1`: moved from tag object `ff5e90c5bdafd1845b02011ae6dae75fe6b19fc0` (`4c02aa8`, v1.5.7) to signed tag object `106abc09dbaf052a3d8e3ac2032bbb12e2ab2edc`, targeting `4d26d00`; GitHub reports it valid and `v1^{}` resolves to the release commit. The release notes, written before the move, still say `v1` targets v1.5.7.
- Pages: `/`, `/spec.md`, `/.well-known/assistant-guide.txt` (guide 2.0.6, GuideCheck reference verifier 2.0.0 Level 3), `/llms.txt`, `/llms-full.txt`, `/sitemap.xml`, and `/index.html` return 200 and match the release commit byte for byte; unknown paths return 404.
- Open at this record: ClawHub publication of the release ZIP with `--name graceful-boundaries-audit`, and a GitHub security advisory for the checker's cross-origin request steering and the publish workflow's tarball gap, which npm 1.5.7 and earlier carry. Both are maintainer actions; record their results here when done.

## Historical delivery queue as of 2026-11-08

Reconciled on 2026-11-08. The former first item, delivering the 1.5.5 maintenance diff as a signed commit and PR, closed with PR #6 and the 1.5.5 and 1.5.6 releases recorded above.

1. Done 2026-11-08: the maintainer chose to migrate the assistant guide to GuideCheck profile 2.0.0 (guide 2.0.0, Level 3 with verifier 2.0.0), pinning `package.json` and `evals/check.js` and disclosing the unpinned test files. Original decision text follows. The declared 0.3.0 contract still verifies at Level 3 with GuideCheck tag `v0.3.0`; the current engine reports Level 2 with `action.exec-unbounded` on `run-live-checker`. Options and evidence are in [agentic-surfaces.md](../docs/agentic-surfaces.md#guidecheck-implementation). Any guide change requires a guide version bump, byte-identical copies, and SHA propagation to README, `llms.txt`, and the disclosure.
2. Done 2026-11-08: the maintainer approved the settings proposal in full. After re-reading live values (unchanged from the 2026-09-07 baseline), Dependabot alerts and security updates were enabled, Actions full-SHA pinning became required, and the `prime` ruleset gained the pull-request rule (zero approvals, resolved threads) and the strict `test` check from app 15368. GitHub also stored its default `require_extra_approval_for_unattributed_changes: true`, which the proposal did not set. After-state: [2026-11-08 evidence](trust/2026-11-08/). Original decision text follows. Decide the bounded GitHub settings proposal in [proposed-github-settings.json](trust/proposed-github-settings.json). It preserves `prime` deletion/force-push protections and no bypass actors; adds PRs, resolved review threads, and an up-to-date successful `test` check from GitHub Actions app 15368; sets zero mandatory approvals; enables dependency alerts/security updates and action SHA enforcement. The current full ruleset is retained in the [baseline evidence](trust/2026-09-07/github-ruleset-prime.json). Re-read provider values before any apply.
3. Done 2026-11-08: the maintainer approved all three. `.github/dependabot.yml` (weekly github-actions), `.github/workflows/codeql.yml` (javascript-typescript, build-mode none), and `.github/workflows/scorecard.yml` (`publish_results: false`, SARIF to code scanning) are pinned to full SHAs. Hosted Scorecard results against the delivered commit are still to be reviewed. Original text follows. Review a separate implementation proposal for GitHub Actions dependency-update automation, JS/TS SAST, and a non-publication Scorecard workflow. Do not enable result publication or display a badge from the partial local scores.
4. When a release is authorized, reconcile registries, propagate the selected version and date, and follow [RELEASE_CHECKLIST.md](../RELEASE_CHECKLIST.md). Preserve v1.5.4. Verify signed delivery objects, exact-commit CI, npm and ClawHub artifacts, the authorized `v1` update, and Pages/live routes separately.
5. For Zenodo, confirm archive creators and specification payload/license scope before connecting or publishing. Prefer one specification record with versioned releases. Do not create separate npm/ClawHub DOI records without an explicit relation model. Add a DOI only after its immutable record resolves correctly.
6. Done 2026-11-08: code-scanning alerts triaged; dispositions in [code-scanning-dispositions.md](trust/2026-11-08/code-scanning-dispositions.md). Fuzzing is addressed by a dependency-free harness rather than a Scorecard-recognized framework.
7. npm trusted publishing (maintainer decision 2026-11-08): `.github/workflows/publish.yml` replaces local-token publication. Complete the setup outside the repository: the npm trusted publisher (repository `snapsynapse/graceful-boundaries`, workflow `publish.yml`, environment `npm`), the GitHub `npm` environment with the maintainer as required reviewer and a `v*` tag policy, then npm publishing access set to require two-factor authentication and disallow tokens. Publish 1.5.7 by dispatching the workflow with tag `v1.5.7`.
8. Continue the [roadmap](../docs/roadmap.md) through real adoption evidence. Keep Action Boundaries and expanded taxonomy optional under existing implementation gates. Best Practices waits for the GuideCheck pilot; profile edits and external outreach stay with their owning scopes and approval gates.

## Handoff reconciliation

The temporary August 28 post-release handoff is transferred into the corrected producer, regression checks, agentic-surface licensing disclosure, release checklist, and delivery queue above. The September 1 signing/Scorecard/citation handoff is transferred into the release signing policy, trust review and proposed settings, citation guidance, and roadmap. Its account-signing prerequisite path no longer exists; current signing configuration and registered-key agreement replace that stale prerequisite. Future-object signature verification remains open.

Both temporary handoffs were removed on 2026-09-07 after these destinations were verified. Their removal closes the handoff-processing task; it does not claim that the patch is published or that every delivery and adoption item is complete.
