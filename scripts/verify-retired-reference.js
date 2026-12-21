"use strict";

const assert = require("node:assert/strict");

function verifyRetiredReference(report) {
  assert.equal(report.target, "https://siteline.to");
  assert.equal(report.reachable, true);
  assert.equal(report.conformanceLevel, 0);
  assert.deepEqual(report.limitsDiscovery.map(({ path, status, found }) => [path, status, found]), [
    ["/api/limits", 410, false],
    ["/.well-known/limits", 404, false],
  ]);
}

if (require.main === module) {
  verifyRetiredReference(JSON.parse(require("node:fs").readFileSync(process.argv[2], "utf8")));
  console.log("Siteline retirement confirmed. No active adopter level was verified.");
}

module.exports = { verifyRetiredReference };
