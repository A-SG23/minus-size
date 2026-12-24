"""A cap on how many requests the hosted service answers in an hour.

Once the service has a public URL, anyone can POST to it. CORS stops another
web page from *reading* an answer; it does not stop a script from asking. Every
/chat call spends the Google key and writes a checkpoint to Supabase, so a loop
left running would run up both. This bounds that.

One global window, deliberately not per client. Behind Render's proxy a
client's address is whatever X-Forwarded-For says, and a caller can write that
header, so a per-IP limit is easy to step around. A global cap cannot be
dodged, and at a portfolio demo's traffic one shared budget is plenty. The cost
is that one heavy caller can use the hour up for everyone, which is the right
way round: the failure is a polite 429, not a bill.

Kept in memory, so it resets on a restart and counts per instance. The free
plan runs exactly one instance.
"""

from __future__ import annotations

import math
import threading
import time
from collections import deque
from typing import Callable


class SlidingWindow:
    """At most ``limit`` hits in any ``window_s`` seconds."""

    def __init__(
        self, limit: int, window_s: float, clock: Callable[[], float] = time.monotonic
    ) -> None:
        if limit < 1:
            raise ValueError("limit must be at least 1")
        self.limit = limit
        self.window_s = window_s
        self._clock = clock
        self._hits: deque[float] = deque()
        self._lock = threading.Lock()

    def _expire(self, now: float) -> None:
        while self._hits and now - self._hits[0] >= self.window_s:
            self._hits.popleft()

    def allow(self) -> bool:
        """Count one hit if there is room, and say whether there was."""
        now = self._clock()
        with self._lock:
            self._expire(now)
            if len(self._hits) >= self.limit:
                return False
            self._hits.append(now)
            return True

    def retry_after_s(self) -> int:
        """Whole seconds until the oldest hit leaves the window."""
        now = self._clock()
        with self._lock:
            self._expire(now)
            if len(self._hits) < self.limit:
                return 0
            return max(1, math.ceil(self.window_s - (now - self._hits[0])))
