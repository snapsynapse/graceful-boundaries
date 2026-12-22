# Adoption Evidence

Scope: Graceful Boundaries implementation validation. This ledger records evidence toward [adoption-validation.md](adoption-validation.md), not certification or directory visibility.

## December 21, 2026 check

The released 1.5.8 checker and the local display fix produced identical Level 0 results. [Siteline](https://siteline.to/) identifies the service as retired. The limits API returned HTTP 410 and the well-known path returned 404. The API reports a December 1 closure date, while the retained December 8 and 15 checks still observed discovery and proactive headers. The precise transition date is unresolved. Preserve the reports as observations on their respective dates. The manual workflow checks this retirement state separately from positive conformance testing.

The [last scheduled run](https://github.com/snapsynapse/graceful-boundaries/actions/runs/50906045048) on December 21 at 21:42 UTC failed its previous Level 4 requirement. Its report recorded Level 0, HTTP 410 and HTTP 404. The retirement verifier accepted the saved report. The December 15 observation below remains the last positive result.

## Historical baseline

Reconciled 2026-09-07 against repository commit `fc2d2e20cd04056fa1cb18ec394155722bc8310c`, the public adopter registry, and GitHub issues. There were no open repository issues at that check. Absence of an issue is not evidence that no unregistered implementation exists.

| Target | Recorded evidence | Gap |
|---|---|---|
| Five assessed services | One registered service: Siteline | Four additional service assessments with retained reports |
| Three Level 1+ implementations | Siteline declares Level 4; fresh packed-consumer passive check passed on 2026-09-07 | Two additional implementations; retain direct refusal evidence for requirements passive checking cannot establish |
| One independent registered adopter | None in `ADOPTERS.md` | One implementation outside the PAICE portfolio; a directory listing or skill install does not qualify |
| Implementation feedback for every implementation | No structured implementation-time and ambiguity report in this ledger | Capture framework, time, unclear fields, checker discrepancies, and middleware changes for Siteline and each new implementation |
| Two deployments exercising advanced metadata | Deployment-specific quota, cost, multi-limit, or Action Boundaries evidence not yet recorded here | Two real deployment reports; separate this from the two-implementer Action Boundaries gate |

Siteline evidence: [registered Level 4 service](../ADOPTERS.md), [discovery endpoint](https://siteline.to/api/limits), and [successful scheduled revalidation](https://github.com/snapsynapse/graceful-boundaries/actions/runs/33397245919) at the baseline commit. A passive Level 4 result reflects observable discovery and proactive headers; it does not independently exercise all refusal paths or certify safety. A fresh packed-consumer check on 2026-09-07 also confirmed passive Level 4; see [maintenance validation evidence](../ops/maintenance.md). The initial retention window was 30 days.

## Retained revalidation reports

The former adopter workflow now runs a [manual retirement check](../.github/workflows/adopter-revalidation.yml) with a 90-day artifact window. Keep these negative observations separate from adopter reports. The table covers scheduled reports available for preservation through 2026-12-21. It excludes manual runs 42563604736 and 42567073140 on November 9. Reviewed reports are copied unmodified into `ops/adoption/<service>/<UTC date>/adopter-result.json`. The companion `adopter-check.log` holds only checker progress lines, duplicates what the JSON records, and is excluded by the repository's `*.log` ignore rule. The runs on 2026-09-28 and 2026-10-05 expired before retention began and are not recoverable; both workflow runs succeeded.

| UTC check time | Service | Workflow run | Checker commit | Observed level | Refusal observed | Report SHA-256 |
|---|---|---|---|---|---|---|
| 2026-10-12T21:46:02.924Z | Siteline | [38312654176](https://github.com/snapsynapse/graceful-boundaries/actions/runs/38312654176) | `2ae50a7` | 4 (passive) | No | `e5e734d7d2435fff8f38b8aa471f26735ec05da6a7bb939d3b0c36a13eddf36f` |
| 2026-10-19T19:21:41.891Z | Siteline | [39310311066](https://github.com/snapsynapse/graceful-boundaries/actions/runs/39310311066) | `2ae50a7` | 4 (passive) | No | `653451b939bd6e2f0f50d910cd2ecc635101147f9391f2ed0baa0e8ff635843d` |
| 2026-10-26T19:23:06.502Z | Siteline | [40386230350](https://github.com/snapsynapse/graceful-boundaries/actions/runs/40386230350) | `2ae50a7` | 4 (passive) | No | `655aac92447b1cfdc4492811e20632b0e0ccb9855eddc6b4e63bff6406f9faf6` |
| 2026-11-02T22:21:23.712Z | Siteline | [41536539812](https://github.com/snapsynapse/graceful-boundaries/actions/runs/41536539812) | `2ae50a7` | 4 (passive) | No | `dba8eb4939a9269049916fafaccf126a51f0bcfae1abe8247c5c51eb2931b9bf` |
| 2026-11-09T23:00:30.177Z | Siteline | [42716808212](https://github.com/snapsynapse/graceful-boundaries/actions/runs/42716808212) | `efc55e3` | 4 (passive) | No | `55f1ba0f6a0df1fa0ad2e0b85b26af3108b63b6ab640bccdadfb6406c7bfc412` |
| 2026-11-16T22:55:36.450Z | Siteline | [43974614167](https://github.com/snapsynapse/graceful-boundaries/actions/runs/43974614167) | `efc55e3` | 4 (passive) | No | `a7f899c28079fa1dab93e91bbe9c9883257ee99a82accf3593d3e4cbada77f3e` |
| 2026-11-24T00:59:43.655Z | Siteline | [45301573981](https://github.com/snapsynapse/graceful-boundaries/actions/runs/45301573981) | `efc55e3` | 4 (passive) | No | `3ab797d02815bb0c0418437fee74bd0636ac665c1d67a9de9d37b50a9c12da9e` |
| 2026-12-01T03:56:19.056Z | Siteline | [46572092326](https://github.com/snapsynapse/graceful-boundaries/actions/runs/46572092326) | `f3ac524` | 4 (passive) | No | `4b783a837ea1a278f43219ecc89f539762932378ac614693439258cde3dd7739` |
| 2026-12-08T03:01:21.058Z | Siteline | [47975458822](https://github.com/snapsynapse/graceful-boundaries/actions/runs/47975458822) | `9ae596f` | 4 (passive) | No | `f9f2588cfdb22237d856532c32ee2fe63b36f63f076ea83446264a32419a079a` |
| 2026-12-15T10:52:40.656Z | Siteline | [49523195690](https://github.com/snapsynapse/graceful-boundaries/actions/runs/49523195690) | `4fa6883` | 4 (passive) | No | `7a3b4ddc059039342e193a2ff38ad995bf78ffead8dd5cb649db0093c203c980` |

Each report confirms discovery at `/api/limits` (seven endpoints through December 1, six on December 8 and 15) and proactive `RateLimit` headers on `/api/scan`. None observes a refusal, so Level 1 and Level 3 requirements remain unexercised by these checks. These are repeated observations of one registered service; they do not raise any target count.

## If assessments resume

1. Obtain a structured implementation report for Siteline using the existing issue-form fields. Record unavailable historical implementation time as unknown.
2. Identify four additional services with an appropriate public endpoint or assessment permission. Check for existing registrations before adding a row.
3. Record the published checker version, invocation, UTC timestamp, service URL, discovery path, raw JSON report, observed versus declared level, and report hash for every assessment.
4. For Level 1 or 3 claims, collect operator-provided or safely observed refusal evidence. Do not force rate limits or outages to raise a score.
5. Request feedback and registrations only through approved outreach. Keep unanswered directory scoping threads and independent-adopter recruitment separate.

## Implementation record

Each future record must name the service and ownership relationship, implementation repository if public, framework or integration path, target and observed conformance, evidence location and timestamp, approximate implementation time or unknown, unclear fields, checker discrepancies, middleware changes, and caller behavior observed. Advanced-metadata claims must include the actual deployment fields and an implementer account of their semantics.

Update target counts only from linked records. Superseded observations remain dated evidence; they do not establish current conformance. Candidate services, downloads, citations, directory listings, and accepted integrations without a conforming deployed service do not increase the implementation count.
