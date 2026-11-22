"""In-memory sliding-window rate limiter and client IP resolution.

One commerce process serves the store, so process memory is enough; a multi-replica
deployment would move the counters to Redis behind the same interface.
"""

import hashlib
import time
from collections import defaultdict, deque

from fastapi import Request

from .config import settings
from .errors import ApiError


class SlidingWindowLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def hit(self, key: str, limit: int, window_s: float = 60.0) -> bool:
        """Record a hit; False when `key` already used `limit` hits in the window."""
        now = time.monotonic()
        hits = self._hits[key]
        while hits and now - hits[0] > window_s:
            hits.popleft()
        if len(hits) >= limit:
            return False
        hits.append(now)
        if len(self._hits) > 50_000:  # bounded memory under a flood of distinct keys
            self._prune(now, window_s)
        return True

    def _prune(self, now: float, window_s: float) -> None:
        for key in [k for k, v in self._hits.items() if not v or now - v[-1] > window_s]:
            del self._hits[key]

    def clear(self) -> None:
        self._hits.clear()


limiter = SlidingWindowLimiter()


def client_ip(request: Request) -> str:
    """The visitor's IP behind Cloudflare Tunnel and nginx. Only trustworthy because the API is
    never published directly: every request comes through the edge, which sets these."""
    cf = request.headers.get("cf-connecting-ip")
    if cf:
        return cf.strip()
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def ip_hash(ip: str) -> str:
    """Keyed hash, so stored values cannot be reversed into addresses."""
    return hashlib.sha256(f"{settings.signing_secret}|{ip}".encode()).hexdigest()


def enforce(request: Request, bucket: str, limit: int | None = None) -> None:
    allowed = limiter.hit(
        f"{bucket}:{client_ip(request)}", limit or settings.auth_rate_limit_per_minute
    )
    if not allowed:
        raise ApiError(
            "rate_limited", 429, "Demasiados intentos. Espera un minuto e inténtalo de nuevo."
        )
