"""Optional FastAPI checks using in-process ASGI requests and a controlled clock."""

import unittest
from types import SimpleNamespace
from unittest.mock import patch

import httpx
from fastapi import FastAPI, Request, Response

from graceful_boundaries import GracefulBoundaries


class RuntimeTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.now = 1000
        clock = SimpleNamespace(monotonic=lambda: self.now)
        self.enterContext(patch("graceful_boundaries.time", clock))
        self.gb = GracefulBoundaries(
            service="Fixture",
            description="In-process search",
            proactive_headers=True,
            max_tracked_keys=4,
            limits={"search": {
                "endpoint": "/search",
                "method": "GET",
                "limits": [
                    {"type": "ip-rate", "maxRequests": 2, "windowSeconds": 10,
                     "description": "Two searches per ten seconds."},
                    {"type": "ip-rate", "maxRequests": 3, "windowSeconds": 60,
                     "description": "Three searches per minute."},
                ],
                "why": "Shared capacity is limited.",
            }},
        )
        app = FastAPI()
        app.get("/api/limits")(self.gb.limits_response)

        @app.get("/search")
        def search(request: Request, response: Response):
            refusal = self.gb.check("search", request)
            if refusal is not None:
                return refusal
            response.headers.update(request.state.gb_headers)
            return {"results": []}

        self.app = app

    async def get(self, route="/search", caller="192.0.2.1", **kwargs):
        transport = httpx.ASGITransport(app=self.app, client=(caller, 1234))
        async with httpx.AsyncClient(transport=transport, base_url="https://fixture.example") as client:
            return await client.get(route, **kwargs)

    async def test_discovery_and_proactive_headers(self):
        discovery = await self.get("/api/limits")
        self.assertEqual(discovery.status_code, 200)
        self.assertIn("s-maxage", discovery.headers["cache-control"])
        self.assertEqual(len(discovery.json()["limits"]["search"]["limits"]), 2)
        result = await self.get()
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.headers["ratelimit"], "limit=2, remaining=1, reset=10")
        self.assertEqual(result.headers["ratelimit-policy"], "2;w=10")

    async def test_both_rules_and_expiry(self):
        for _ in range(2):
            self.assertEqual((await self.get()).status_code, 200)
        refused = await self.get(headers={"X-Forwarded-For": "192.0.2.9"})
        self.assertEqual(refused.status_code, 429)
        self.assertEqual(refused.json()["error"], "rate_limit_exceeded")
        self.assertEqual(refused.json()["retryAfterSeconds"], 10)
        self.assertEqual(refused.json()["why"], "Shared capacity is limited.")
        self.assertEqual(refused.headers["retry-after"], "10")
        self.now += 10
        longer = await self.get()
        self.assertEqual(longer.status_code, 429)
        self.assertEqual(longer.json()["limit"], "Three searches per minute")
        self.assertEqual(longer.headers["retry-after"], "50")
        self.now += 50
        self.assertEqual((await self.get()).status_code, 200)

    async def test_caller_isolation_and_eviction(self):
        for _ in range(2):
            await self.get()
        self.assertEqual((await self.get()).status_code, 429)
        for caller in ("192.0.2.2", "192.0.2.3"):
            self.assertEqual((await self.get(caller=caller)).status_code, 200)
        # Two rules per caller fill the four-key store. The oldest pair is gone.
        self.assertEqual((await self.get()).status_code, 200)


if __name__ == "__main__":
    unittest.main()
