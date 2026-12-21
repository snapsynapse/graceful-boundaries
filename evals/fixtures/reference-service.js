"use strict";

// Self-contained so the CLI test can run it in an isolated child process.
module.exports = function referenceService(url, options) {
  const accept = new Headers(options.headers).get("accept");
  if (url.pathname === "/api/limits") {
    const rule = { type: "ip-rate", maxRequests: 10, windowSeconds: 60, description: "Ten requests per minute." };
    return Response.json({
      service: "Offline fixture",
      description: "Passive discovery and proactive headers",
      limits: { items: { endpoint: "/items", method: "GET", limits: [rule] } },
    }, { headers: { "Cache-Control": "public, max-age=60" } });
  }
  if (url.pathname === "/items") {
    return Response.json([], { headers: {
      RateLimit: "limit=10, remaining=9, reset=60",
      "RateLimit-Policy": "10;w=60",
    } });
  }
  if (url.pathname === "/" && accept === "text/html") return new Response("<p>Available public items</p>");
  if (url.pathname === "/" && accept === "text/markdown") return new Response("# Available public items");
  return new Response(null, { status: 404 });
};
