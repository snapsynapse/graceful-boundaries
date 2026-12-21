# Code scanning dispositions

Date: 2026-11-08
Repository: snapsynapse/graceful-boundaries
Scope: every code-scanning alert opened by the first CodeQL and Scorecard analyses of `main`.

## Provider reconciliation on 2026-12-21

The original review overstated completion. At the start of this review on `79f9396`, GitHub showed #1 and #4 dismissed, #2 fixed, #3 and #5 open, and no open CodeQL alerts. Both findings came from [OpenSSF Scorecard](https://github.com/ossf/scorecard/blob/main/docs/checks.md).

GitHub confirmed #3 dismissed as “won't fix” on 2026-12-21 at 20:14:42 UTC. A separate query confirmed #5 was the only remaining open alert. The maintainer accepted the absence of a recognized integration during sunset. The [extended test results](../../maintenance.md#local-checker-verification-on-2026-12-21) cover the local repair. It had not reached main or the published 1.5.8 checker at dismissal.

- [#3 Fuzzing](https://github.com/snapsynapse/graceful-boundaries/security/code-scanning/3), medium. The [seeded suite](../../../evals/test-security.js) runs through `npm test` on push and pull request. Seed 20261108 exercises 19 targets with 400 cases each plus checks for large inputs, display escaping and same-origin probes. Three prior crashes have regression cases. Fixed seeds repeat inputs. This does not provide continuous coverage-guided exploration. A recognized integration would require a separate tooling decision under the no-dependency rule. Reassess when parser scope or CI coverage changes.
- [#5 CII Best Practices](https://github.com/snapsynapse/graceful-boundaries/security/code-scanning/5), low. GitHub confirmed dismissal as “won't fix” on December 21, 2026 at 20:31:45 UTC. The maintainer chose a [local review of all 67 passing criteria](../openssf-passing-2026-12-21.md) without enrollment. The review records alignment in spirit and gaps. The subsequent provider check found zero open code-scanning alerts. Dismissal confers no badge and leaves private advisories separate.

A dismissal removes the current reminder across branches. It leaves the tests and Scorecard result unchanged.

## CodeQL

| Alert | Rule | Disposition |
|---|---|---|
| #6, #7, #8, #11 | `js/polynomial-redos`, `js/bad-tag-filter` in `evals/check.js` | Fixed in PR #15 (released in 1.5.7). |
| #9, #10 | `js/incomplete-sanitization` in `evals/test-agentic-surfaces.js` | Fixed in PR #15. |
| #12, #13 | `js/double-escaping` in the vendored search validators | Fixed in PR #15; re-vendored from skill v9 in PR #16. |
| #14, #15 | `js/incomplete-url-substring-sanitization` in `evals/test-agentic-surfaces.js` | Dismissed as false positive: a docs drift test asserts repository files contain the canonical ClawHub URL; no URL is parsed or trusted. |

## Scorecard at the November review

| Alert | Check | Disposition |
|---|---|---|
| #1 | Branch-Protection (4) | Dismissed, won't fix. The maintainer approved the `prime` ruleset on 2026-11-08 with pull requests and the strict `test` check required and zero approvals, because the repository has a sole maintainer. Remaining warnings (approvers, code-owner review, stale-review dismissal) require a second reviewer. Revisit when a co-maintainer joins. |
| #2 | SAST (8) | Left open. CodeQL now runs on every push and pull request; the score rises as older unanalyzed commits leave Scorecard's 30-commit window. |
| #3 | Fuzzing (0) | Mitigated locally. The proposed dismissal was unconfirmed. The repository forbids npm dependencies, and Scorecard recognizes only fuzzing frameworks such as fast-check, OSS-Fuzz, or ClusterFuzzLite. A dependency-free seeded fuzz harness in `evals/test-security.js` now runs in CI on every push; on its first run it found three crash bugs in the checker, fixed in the same change. |
| #4 | Code-Review (0) | Dismissed, won't fix. Same sole-maintainer decision as #1: changes land through pull requests with required CI, without a second approver. |
| #5 | CII-Best-Practices (0) | The November proposal deferred enrollment pending the GuideCheck pilot. Dismissal was unconfirmed. |

Dismissals are reversible in the GitHub code-scanning view. Check the live alert list before acting.
