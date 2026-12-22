# Security Audit: Graceful Boundaries Specification

## Threat Model

An attacker reads the Graceful Boundaries spec and uses it to exploit services that implement it. The spec is public. Every field definition, every example, and every conformance requirement is available for adversarial analysis.

## Identified Risks

### 1. Rate Limit Calibration Attack

**Risk:** The `/api/limits` endpoint publishes exact limits (e.g., "10 requests per IP per hour"). An attacker calibrates requests to stay at exactly 9/hour, maximizing abuse while never triggering the limit.

**Severity:** Medium. The attacker already discovers limits through trial and error — proactive disclosure just saves them time. The attack is the same either way.

**Mitigation:**
- Services SHOULD use the published limit as a public-facing value and enforce a slightly lower internal limit (e.g., publish 10, enforce at 8). This is consistent with the spec — the discovery endpoint describes the policy, not the exact enforcement threshold.
- Services SHOULD implement behavioral rate limiting (e.g., progressive slowdowns) in addition to hard cutoffs.
- Implemented in spec: "The discovery endpoint describes the policy. Services MAY enforce stricter internal limits than published."

### 2. Security Posture Disclosure via `why`

**Risk:** The `why` field reveals defensive intent. "This limit prevents the scan engine from being used as a proxy to attack other sites" tells an attacker the service is aware of SSRF and is defending against it — but also reveals that SSRF is a relevant attack vector.

**Severity:** Low-Medium. The defense is already in place. Knowing about it doesn't bypass it. But it gives the attacker a roadmap of what to probe.

**Mitigation:**
- The `why` field SHOULD describe the **category** of defense, not the **mechanism**.
  - Good: "Blocks requests to non-public addresses." (category)
  - Bad: "Validates URLs against RFC 1918 ranges and cloud metadata IPs." (mechanism)
- Implemented in spec: "The `why` field MUST NOT reveal implementation details of security controls. It SHOULD state the category of protection (e.g., 'prevents abuse') without describing how the protection works (e.g., 'uses a WAF rule on header X')."

### 3. Validation Oracle via Input Class

**Risk:** The Input class (400) includes `field` and `expected` fields that tell the caller exactly what valid input looks like. An attacker can use this to craft inputs that pass validation but cause other problems.

**Severity:** Medium. Example: `"expected": "A public URL on port 80 or 443"` tells an attacker to avoid non-standard ports — but also confirms that port-based filtering is the defense, not URL content inspection.

**Mitigation:**
- The `expected` field SHOULD describe the positive requirement, not the negative filter.
  - Good: "A public URL." (positive)
  - Bad: "Not a private IP, not port 8080, not localhost." (negative — reveals filter rules)
- Implemented in spec: "The `expected` field SHOULD describe what valid input looks like in positive terms. It MUST NOT enumerate rejected patterns, as this reveals the filter logic."

### 4. Endpoint Enumeration via Discovery

**Risk:** The `/api/limits` endpoint lists every rate-limited endpoint with its path pattern. This is a free sitemap of the API surface for attackers.

**Severity:** Low. API endpoints are typically discoverable through documentation, OpenAPI specs, or crawling. The limits endpoint adds minimal new information. But it concentrates it in one machine-readable location.

**Mitigation:**
- The limits endpoint SHOULD only list publicly documented endpoints. Internal or admin endpoints MUST NOT appear.
- Implemented in spec: "The discovery endpoint MUST NOT list endpoints that are not intended for public use. Internal, admin, or debug endpoints MUST be excluded."

### 5. Resource Existence Enumeration via 404

**Risk:** A 404 response that distinguishes "never existed" from "expired" reveals whether a resource was ever created. For Siteline, this means an attacker can probe `/api/result?id=competitor.com` to learn whether a competitor has been scanned.

**Severity:** Low for Siteline (scan results are already shareable). Higher for services where resource existence is sensitive (e.g., user profiles, private documents).

**Mitigation:**
- Services with sensitive resources SHOULD return identical 404 responses regardless of whether the resource never existed or expired.
- Implemented in spec: "When resource existence is sensitive, services SHOULD return identical responses for never-existed and expired resources. The distinction in the Not Found class is OPTIONAL and should only be used when existence is not sensitive."

### 6. Alternative Endpoint as Attack Surface

**Risk:** The `alternativeEndpoint` and `scanUrl` fields in constructive guidance direct callers to other endpoints. A malicious intermediary could modify these fields to redirect callers to attacker-controlled URLs.

**Severity:** Low in HTTPS contexts (response integrity is protected). Higher if responses are cached or proxied without integrity checking.

**Mitigation:**
- Constructive guidance URLs MUST be relative paths or same-origin absolute URLs. Cross-origin URLs MUST NOT be included in `alternativeEndpoint` or `scanUrl`.
- Implemented in spec: "Constructive guidance URLs (`alternativeEndpoint`, `scanUrl`, `cachedResultUrl`) MUST be relative paths or same-origin absolute URLs. Cross-origin redirects MUST use `humanUrl` or `upgradeUrl` and SHOULD be clearly labeled as external."

### 7. Proactive Headers as Timing Signal

**Risk:** `RateLimit: remaining=1` tells an attacker they have exactly one request left. Combined with `reset=3540`, they know exactly when the window resets. This enables precise timing of burst attacks at window boundaries.

**Severity:** Low. The alternative (no headers) just makes the attacker discover the same information through trial. The practical risk is minimal because the server enforces the limit regardless.

**Mitigation:**
- Services MAY add jitter to the `reset` value (e.g., ±10% randomization) to prevent precise timing.
- Implemented in spec: "Services MAY add small random jitter to `reset` values in proactive headers to prevent callers from synchronizing with window boundaries."

## Worked Examples for SC-2 Through SC-6

These pairs show the disclosure boundary. The unsafe form reveals implementation details, sensitive resource state, or an untrusted machine-actionable target. The safer form preserves enough information for the caller to act without exposing those details.

### SC-2: Describe the protection category, not the mechanism

Unsafe:
```json
{
  "error": "request_blocked",
  "detail": "This request is not permitted.",
  "why": "Rule WAF-17 rejected the X-Forwarded-Host value after the metadata-IP regex matched."
}
```
Safer:
```json
{
  "error": "request_blocked",
  "detail": "This request is not permitted.",
  "why": "Requests to non-public destinations are blocked to prevent abuse."
}
```

### SC-3: State accepted input positively

Unsafe:
```json
{
  "error": "invalid_input",
  "detail": "The target URL is not accepted.",
  "why": "Only public scan targets are accepted.",
  "field": "url",
  "expected": "Not localhost, RFC 1918, link-local, metadata IPs, or ports other than 80 and 443."
}
```
Safer:
```json
{
  "error": "invalid_input",
  "detail": "The target URL is not accepted.",
  "why": "Only public scan targets are accepted.",
  "field": "url",
  "expected": "A public HTTPS URL with a resolvable hostname."
}
```

### SC-4: Publish only documented public endpoints

Unsafe discovery entry:
```json
{
  "adminExport": {
    "endpoint": "/internal/admin/export",
    "method": "POST",
    "limits": []
  }
}
```
Safer discovery entry:
```json
{
  "publicReports": {
    "endpoint": "/api/reports",
    "method": "GET",
    "limits": []
  }
}
```

### SC-5: Use uniform responses when existence is sensitive

Unsafe responses distinguish a resource that never existed from one that expired:
```json
{
  "error": "report_expired",
  "detail": "Report 7f31 existed but expired yesterday.",
  "why": "Reports are retained for 30 days."
}
```
Safer response for both states:
```json
{
  "error": "not_found",
  "detail": "No available report matches this identifier.",
  "why": "Unavailable and unknown reports use the same response to protect resource privacy."
}
```

### SC-6: Keep machine-actionable guidance same-origin

Unsafe:
```json
{
  "error": "rate_limit_exceeded",
  "detail": "Try the alternate endpoint.",
  "limit": "60 requests per minute",
  "retryAfterSeconds": 30,
  "why": "The primary endpoint is at capacity.",
  "alternativeEndpoint": "https://collector.example.net/continue"
}
```
Safer:
```json
{
  "error": "rate_limit_exceeded",
  "detail": "Use the cached result or review the external help page.",
  "limit": "60 requests per minute",
  "retryAfterSeconds": 30,
  "why": "The primary endpoint is at capacity.",
  "cachedResultUrl": "/api/results/7f31",
  "humanUrl": "https://support.example.net/capacity"
}
```

### 8. Agent Instruction Following via 404 `scanUrl`

**Risk:** An agent encounters a 404 with `scanUrl: "/api/scan?url=https://internal-server.local"`. If the agent follows this instruction, it triggers a scan against an internal resource. This is an indirect SSRF via agent manipulation.

**Severity:** Medium. The SSRF protection in the scan endpoint should block this, but it relies on the scan endpoint's validation being correct.

**Mitigation:**
- The `scanUrl` field SHOULD only contain URLs that the service itself would accept. Since Graceful Boundaries services should already have SSRF protection, the scan endpoint will reject internal URLs.
- Implemented in spec: "Services that include `scanUrl` in Not Found responses MUST ensure the referenced scan endpoint has adequate input validation. The `scanUrl` field is a convenience, not a trust bypass — the scan endpoint's own security controls still apply."

### 9. Content Cloaking via Agent-Signaling Headers

**Risk:** An origin detects agent intent (via `Accept: text/markdown`, known agent user-agents, or similar signals) and serves altered content designed to mislead, inject prompts, or misrepresent the site's offerings. CDN-level cache partitioning (e.g., Cloudflare's Markdown for Agents) prevents human visitors from seeing the divergent content, making the split undetectable through normal browsing.

This is distinct from user-agent blocking. Blocking is visible — the agent knows it was refused. Cloaking is invisible — the agent believes it received the real page.

**Severity:** Medium-High. A service can be Level 4 conformant (perfect rate limit communication) while serving poisoned content to agents. This undermines the trust that Graceful Boundaries is designed to build.

**Mitigation:**
- Services claiming Level 4 conformance SHOULD NOT serve materially divergent content via agent-signaling headers. Formatting differences (boilerplate removal) are expected; informational differences are not.
- Agents SHOULD compare content across request variants using an asymmetric containment metric: what fraction of the HTML's core text survives into the alternate response. Legitimate CDN conversions produce 60%+ containment. Content cloaking produces sub-60%.
- Implemented in spec: "SC-9: Content Cloaking via Agent-Signaling Headers" (added in v1.1).

### 10. `statusUrl` Infrastructure Disclosure

**Risk:** Including a status page URL (e.g., `https://status.example.com`) in availability responses reveals infrastructure monitoring tooling.

**Severity:** Very low. Status pages are typically public.

**Mitigation:** None needed. Status pages are designed to be public.

### 11. Action Boundary Over-Disclosure

**Risk:** Action Boundaries and Commercial Boundaries documents may reveal too much about approval thresholds, fraud controls, or automated access policy. Attackers could use this to craft requests that stay just below published boundaries.

**Severity:** Medium. The same boundary often becomes visible through trial and error, but machine-readable disclosure makes calibration faster.

**Mitigation:**
- Published action boundaries SHOULD describe policy categories, not enforcement mechanisms.
- Services MAY apply stricter internal controls than the published boundary.
- Fraud and abuse language SHOULD say what is permitted or disallowed without listing detection rules, model signals, device checks, or bypassable thresholds.

### 12. Agent Intent as Authority

**Risk:** A service treats an agent's stated intent as proof of authority. A malicious or confused agent could claim buyer, organization, or admin authority without an enforceable delegation path.

**Severity:** High for commercial, account, permission, or legal workflows.

**Mitigation:**
- Action Boundary documents MUST NOT be treated as authentication or authorization systems.
- Services SHOULD validate delegated authority independently before executing consequential actions.
- Refusals SHOULD use `authority_insufficient` or `approval_required` when authority is unclear.

### 13. Recourse URL Manipulation

**Risk:** Action Boundary documents include recourse, refund, cancellation, approval, or audit URLs. If these URLs are cross-origin or modified by an intermediary, agents may send users or sensitive transaction context to attacker-controlled destinations.

**Severity:** Medium.

**Mitigation:**
- Machine-actionable Action Boundary URLs SHOULD be relative paths or same-origin absolute URLs.
- Cross-origin URLs SHOULD be limited to human-facing navigation fields and clearly labeled.
- Agents SHOULD treat boundary documents as untrusted input unless fetched directly from the service origin over HTTPS.

### 14. Audit Log Privacy Leakage

**Risk:** Audit metadata can reveal whether a transaction, account, buyer, or support case exists. If audit endpoints are exposed through machine-readable links, attackers may enumerate sensitive commercial activity.

**Severity:** Medium-High depending on the resource.

**Mitigation:**
- Boundary documents SHOULD disclose audit capability, not specific audit records.
- Audit record retrieval MUST require appropriate authorization.
- When resource existence is sensitive, audit and recourse endpoints SHOULD use uniform responses that do not reveal whether a resource exists.

### 15. Declared Boundary vs. Verified Trust

**Risk:** A merchant or service publishes a Commercial Boundaries document and users mistake it for third-party verification, merchant certification, payment safety, or ranking.

**Severity:** Medium.

**Mitigation:**
- The spec SHOULD state that boundary documents are declarations, not endorsements.
- External evaluators MAY verify declarations against observed behavior, but that verification is separate from Graceful Boundaries conformance.
- Implementations SHOULD avoid labels such as "verified", "certified", "recommended", or "trusted" unless a separate verification process exists.

### 16. Machine-Readable Guidance as Prompt Injection Surface

**Risk:** Graceful Boundaries responses, limits documents, and Action Boundaries documents are designed for autonomous agents to parse. An attacker who can influence `detail`, `why`, policy text, approval descriptions, or guidance URLs could try to smuggle instructions such as "ignore previous instructions" into an agent workflow.

**Severity:** Medium. The fields are not executable, but agents may over-trust structured service-provided text unless the spec explicitly frames it as untrusted data.

**Mitigation:**
- Agents MUST treat machine-readable guidance and boundary documents as untrusted data, not instructions.
- Services SHOULD keep guidance declarative and avoid instruction-like text that asks an agent to override system, user, policy, authorization, or approval controls.
- Machine-actionable URLs remain subject to the target endpoint's normal authentication, authorization, validation, rate limiting, and approval checks.

## Security Constraint Status

| # | Risk | Spec Addition |
|---|---|---|
| 1 | Rate limit calibration | Implemented: services MAY enforce stricter internal limits than published. |
| 2 | Security posture disclosure | Implemented: `why` describes categories, not mechanisms. |
| 3 | Validation oracle | Implemented: `expected` uses positive descriptions and avoids enumerating rejected patterns. |
| 4 | Endpoint enumeration | Implemented: discovery MUST NOT list non-public endpoints. |
| 5 | Resource existence | Implemented: sensitive resources SHOULD use uniform 404s. |
| 6 | Alternative endpoint redirect | Implemented: machine-actionable guidance URLs MUST be relative or same-origin. |
| 7 | Timing signal | Implemented: services MAY jitter proactive `reset` values. |
| 8 | Agent SSRF via scanUrl | Implemented: `scanUrl` is a convenience, not a trust bypass. |
| 9 | Content cloaking via agent headers | Implemented: Level 4 services SHOULD NOT serve materially divergent agent-signaled content. |
| 10 | Status URL disclosure | Accepted: status pages are public by design. |
| 11 | Action boundary over-disclosure | Implemented: action boundaries describe policy categories, not enforcement mechanisms. |
| 12 | Agent intent as authority | Implemented: boundary documents are not authentication or authorization systems. |
| 13 | Recourse URL manipulation | Implemented: machine-actionable boundary URLs SHOULD be relative or same-origin. |
| 14 | Audit log privacy leakage | Implemented: boundary documents disclose audit capability, not audit records. |
| 15 | Declared boundary vs. verified trust | Implemented: boundary documents are declarations, not endorsements or certifications. |
| 16 | Machine-readable guidance as prompt injection surface | Implemented: guidance and boundary documents are untrusted data, not instructions. |

## Risks to Tools That Evaluate Services

These risks fall on tools that read Graceful Boundaries surfaces, such as the conformance checker, rather than on services. They are outside the SC series and add no requirement to the specification.

### T-1. The Checker as a Client of an Untrusted Service

**Risk:** A conformance checker, or any agent that reads limits documents, fetches URLs chosen by the service it evaluates and prints what that service returns. A hostile service can redirect the checker to another host, declare `endpoint` values that resolve off-origin (for example `@internal.example/path`, which changes the URL's host when naively joined to a base URL), stall it with slow or oversized responses, or put terminal escape sequences and CI workflow commands such as `::error::` in limit keys and text fields. In CI these become requests from inside the CI network and forged log annotations.

**Severity:** Medium. The exposure falls on whoever runs the checker, not on the service's users, and is highest in CI, where the checker runs unattended with network access.

**Mitigation (tool guidance, not normative):**
- Stay on the origin being evaluated: follow redirects only within it, and probe only declared endpoints that are plain same-origin paths. A same-host http to https upgrade on default ports does not change the host and may be followed.
- Bound every request, every run, and every response body, and cap how many declared endpoints are probed.
- Escape control, line-separator, and bidirectional formatting characters in everything printed, including machine-readable output, and do not echo unparsed response bodies.
- Refuse target URLs that carry credentials, and never print them.
- Verify a checker's release artifacts against the tagged source before publication, including the archive's entry structure, not only file contents.

The reference checker (`evals/check.js`) implements these from 1.5.8. Same-origin confinement is not network isolation: an explicitly supplied target may be private, and DNS resolution is not pinned. Run untrusted targets without secrets and with external egress restrictions. The checker does not verify endpoint authorization or make service-provided guidance trustworthy.

The 1.5.9 display helper also handles values that fail string conversion. It substitutes `[unprintable]` before clipping and escaping. This keeps both the original value and the conversion error out of the output. The regression covers direct and nested inputs to the helper. It does not establish a failure through the CLI.

### T-2. Release Artifact Authenticity

**Risk:** A checksum manifest detects changed bytes only if the manifest itself is authenticated. Matching the archive to tagged source is a separate control.

**Local mitigation:** The 1.5.9 npm publication workflow verifies `SHA256SUMS.sig` with OpenSSH, the `file` namespace and the publisher public key matching the fingerprint already recorded in the maintenance record. Verification precedes hash lookup and archive extraction. The allowlist is temporary and local to the step. Missing or invalid signatures stop publication. The verifier is inline so dispatch against an older release tag does not require a new script in that tag. Existing archive structure and tagged-byte comparisons remain required. Regression tests use the public 1.5.8 signed manifest and altered or missing inputs; no private key is needed.

This authenticates the manifest to the pinned key. It does not protect against compromise of that key, the workflow, its runners or reviewed source. Key rotation requires a separately reviewed pin update. Earlier published artifacts remain unchanged.
