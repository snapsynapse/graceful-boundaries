# Adopters

Services declare their own level. The checker can observe discovery and proactive headers without triggering a refusal.

Implementation feedback is tracked through the [adoption validation plan](docs/adoption-validation.md). Checks are manual. The [evidence ledger](docs/adoption-evidence.md) dates each retained observation. Badges reflect declarations and do not update automatically.

## Historical registry

Siteline has retired. Its row records the original declaration. The [December 21 check](docs/adoption-evidence.md) found no discovery endpoint. There are no current verified listings.

| Service | Level | Discovery endpoint | Declared | Evidence |
|---|---|---|---|---|
| [Siteline](https://siteline.to/) | 4 | `/api/limits` | 2026-05 | [Historical observations](docs/adoption-evidence.md) |

## Request a listing

The project is Inactive. Review is discretionary and has no deadline.

1. Implement the spec. The [implementation guide](docs/implementation-guide.md), [middleware examples](examples/middleware/), and [worked limits.json examples](examples/limits/) cover the common paths.
2. Check your deployment.

Replace: https://your-service.example -> the service origin you are authorized to check
Customize
```bash
npx graceful-boundaries check https://your-service.example
```
3. [Open a registration issue](https://github.com/snapsynapse/graceful-boundaries/issues/new?template=register_adopter.yml) with the service URL. Include the dated result. A pull request is optional.

A listing is eligible for review when the checker confirms the discovery endpoint and the declared level is consistent with what can be verified passively. A passive score of 2 or 4 covers the observable signals only. Levels 1 and 3 require observing a live refusal, so the registry records them as declared rather than passively confirmed.

Listing is descriptive, not an endorsement. Entries that stop verifying may be removed at any time. The conformance level reflects the service at the date declared; services are responsible for keeping their row current.

## Badges

Embed a conformance badge in your README or docs via the shields.io endpoint. This example assumes a Level 4 declaration.

Literal
```markdown
![Graceful Boundaries Level 4](https://img.shields.io/endpoint?url=https://gracefulboundaries.dev/badges/level-4.json)
```

Available endpoints:

| Level | Endpoint |
|---|---|
| Level 4 | `https://gracefulboundaries.dev/badges/level-4.json` |
| Level 3 | `https://gracefulboundaries.dev/badges/level-3.json` |
| Level 2 | `https://gracefulboundaries.dev/badges/level-2.json` |
| Level 1 | `https://gracefulboundaries.dev/badges/level-1.json` |
| N/A | `https://gracefulboundaries.dev/badges/not-applicable.json` |

A badge is a self-declaration. Compare it with dated results and inspect actual refusals before relying on it.
