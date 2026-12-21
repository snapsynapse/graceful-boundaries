# Security Policy

## Maintenance during sunset

Graceful Boundaries is Inactive. Review is discretionary. There is no guaranteed response time, patch schedule or backport policy. Include the affected version or commit and a minimal reproduction with sensitive information removed. Use the private channel for checker, Action, packaging and example issues as well as specification concerns.

## Using the checker safely

Use checker 1.5.8 or later. Request-steering protections first shipped in 1.5.8, as documented in the public [1.5.8 security notes](CHANGELOG.md#158---2026-12-03). Upgrade installed npm packages and CLI invocations. For the Action, pin the verified 1.5.8 commit `4d26d0050f79f525f7247d2feef3ee2b3ed4a68e` or a later reviewed release commit.

Evaluate only targets you are authorized to contact. The checker confines service-selected requests to the evaluated origin; it does not block an explicitly supplied private target or enforce network isolation against DNS changes. For untrusted targets, run without secrets or ambient credentials and restrict network egress outside the process. Conformance results are observations, not proof of service safety or authorization.

## Reporting a vulnerability

If you discover a security issue in the Graceful Boundaries specification or its conformance checker, report it privately:

1. Preferred: open a private advisory at https://github.com/snapsynapse/graceful-boundaries/security/advisories/new (requires a GitHub account).
2. Otherwise, email security@paice.work.

The same contacts are published, in this order, in [`/.well-known/security.txt`](https://gracefulboundaries.dev/.well-known/security.txt) (RFC 9116).

Do not open a public issue for security vulnerabilities.

## Scope

**In scope:**
- Spec requirements that could lead services to disclose sensitive information (e.g., a required field that reveals internal architecture)
- Checker and Action security issues, including unsafe requests, misleading assessments and unsafe output
- Security issues in distributed examples, packaging and release tooling
- Threat model gaps in [SECURITY-AUDIT.md](SECURITY-AUDIT.md) (SC-1 through SC-16)

**Out of scope:**
- Design philosophy disagreements about what the spec should require
- Vulnerabilities in specific implementations of the spec (report those to the service operator)
- The retired Siteline service and other operators’ deployments

## Threat model

See [SECURITY-AUDIT.md](SECURITY-AUDIT.md) for the full threat model covering rate limit calibration attacks, security posture disclosure, validation oracles, content cloaking, untrusted machine-readable guidance, and other considerations.
