from datetime import UTC, datetime, timedelta
from pathlib import Path
from time import tzset
from typing import TYPE_CHECKING, Self, cast
from unittest.mock import AsyncMock

import pytest
from aiohttp import ClientSession
from fastapi import HTTPException
from redis.asyncio import Redis
from redis.exceptions import LockNotOwnedError

from atciss.app.controllers.wx_radar import wx_radar_frames, wx_radar_observation
from atciss.app.utils import wx_radar as wx_radar_utils
from atciss.app.utils.wx_radar import (
    FORECAST_RUN_KEY,
    LATEST_KEY,
    forecast_key,
    forecast_times,
    get_map_url,
    obs_key,
    observed_times,
    parse_reference_time,
)
from atciss.tasks.wx_radar import fetch_wx_radar, update_wx_radar

if TYPE_CHECKING:
    from atciss.app.models import User

REFERENCE = datetime(2026, 11, 17, 16, 35, tzinfo=UTC)
PNG = b"\x89PNG fake"


class FakeRedis:
    """The few binary Redis commands the wx radar task and controller use."""

    def __init__(self) -> None:
        super().__init__()
        self.store: dict[str, bytes] = {}
        self.ttls: dict[str, int | None] = {}

    async def exists(self, key: str) -> int:
        return int(key in self.store)

    async def set(self, key: str, value: bytes | str, ex: int | None = None) -> bool:
        self.store[key] = value if isinstance(value, bytes) else value.encode()
        self.ttls[key] = ex
        return True

    async def get(self, key: str) -> bytes | None:
        return self.store.get(key)

    def pipeline(self) -> "FakePipeline":
        return FakePipeline(self)


class FakePipeline:
    def __init__(self, redis: FakeRedis) -> None:
        super().__init__()
        self.redis = redis
        self.keys: list[str] = []

    async def __aenter__(self) -> Self:
        return self

    async def __aexit__(self, *_: object) -> None:
        return None

    def exists(self, key: str) -> "FakePipeline":
        self.keys.append(key)
        return self

    async def execute(self) -> list[int]:
        return [int(key in self.redis.store) for key in self.keys]


def as_redis(fake: FakeRedis) -> Redis:
    return cast("Redis", fake)


def test_parse_reference_time() -> None:
    xml = (Path(__file__).parent / "data" / "wx_radar" / "capabilities.xml").read_text()
    assert parse_reference_time(xml) == REFERENCE
    assert parse_reference_time("<nothing/>") is None


def capabilities(*attributes: str) -> str:
    return f"<Layer><Dimension {' '.join(attributes)}>2026-11-14T00:00:00Z</Dimension></Layer>"


def test_parse_reference_time_ignores_attribute_order_and_extras() -> None:
    reordered = capabilities(
        'units="ISO8601"', 'default="2026-11-17T16:35:00.000Z"', 'name="REFERENCE_TIME"'
    )
    assert parse_reference_time(reordered) == REFERENCE
    extra = capabilities(
        'name="REFERENCE_TIME"', 'nearestValue="0"', 'default="2026-11-17T16:35:00Z"'
    )
    assert parse_reference_time(extra) == REFERENCE
    # Other dimensions are not mistaken for the reference time.
    other = capabilities('name="time"', 'default="current"')
    assert parse_reference_time(other) is None
    assert parse_reference_time(capabilities('name="REFERENCE_TIME"')) is None
    assert parse_reference_time(capabilities('name="REFERENCE_TIME"', 'default="soon"')) is None


def test_parse_reference_time_reads_a_time_without_zone_as_utc(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Test with local non-UTC time, to confirm parsing as UTC.
    monkeypatch.setenv("TZ", "Europe/Berlin")
    tzset()
    try:
        naive = capabilities('name="REFERENCE_TIME"', 'default="2026-11-17T16:35:00"')
        assert parse_reference_time(naive) == REFERENCE
        offset = capabilities('name="REFERENCE_TIME"', 'default="2026-11-17T17:35:00+01:00"')
        assert parse_reference_time(offset) == REFERENCE
    finally:
        monkeypatch.undo()
        tzset()


def test_frame_times() -> None:
    observed = observed_times(REFERENCE)
    assert observed[0] == REFERENCE
    assert observed[-1] == REFERENCE - timedelta(hours=6)
    assert len(observed) == 73

    forecast = forecast_times(REFERENCE)
    assert forecast[0] == REFERENCE + timedelta(minutes=5)
    assert forecast[-1] == REFERENCE + timedelta(hours=2)
    assert len(forecast) == 24


def test_getmap_url() -> None:
    url = get_map_url(REFERENCE)
    assert "layers=dwd%3ANiederschlagsradar" in url
    assert "time=2026-11-17T16%3A35%3A00.000Z" in url
    assert "srs=EPSG%3A3857" in url


class Fetcher:
    def __init__(self, fail: set[datetime] | None = None) -> None:
        super().__init__()
        self.calls: list[datetime] = []
        self.fail = fail or set()

    async def __call__(self, _http: ClientSession, time: datetime) -> bytes | None:
        self.calls.append(time)
        return None if time in self.fail else PNG


@pytest.fixture
def reference(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(
        "atciss.tasks.wx_radar.fetch_reference_time", AsyncMock(return_value=REFERENCE)
    )


HTTP = cast("ClientSession", None)


@pytest.mark.usefixtures("reference")
async def test_update_stores_frames_in_priority_order() -> None:
    redis = FakeRedis()
    fetcher = Fetcher()
    await update_wx_radar(HTTP, as_redis(redis), fetcher)

    assert fetcher.calls[0] == REFERENCE
    assert fetcher.calls[1 : 1 + 24] == forecast_times(REFERENCE)
    assert fetcher.calls[1 + 24 :] == observed_times(REFERENCE)[1:]
    assert len(fetcher.calls) == 1 + 24 + 72
    assert redis.store[LATEST_KEY] == b"2026-11-17T16:35:00Z"
    assert redis.store[FORECAST_RUN_KEY] == b"2026-11-17T16:35:00Z"
    assert redis.store[obs_key(REFERENCE)] == PNG


@pytest.mark.usefixtures("reference")
async def test_update_skips_existing_frames() -> None:
    redis = FakeRedis()
    await update_wx_radar(HTTP, as_redis(redis), Fetcher())
    again = Fetcher()
    await update_wx_radar(HTTP, as_redis(redis), again)
    assert not again.calls


@pytest.mark.usefixtures("reference")
async def test_forecast_run_only_switches_when_complete() -> None:
    redis = FakeRedis()
    missing = forecast_times(REFERENCE)[3]
    await update_wx_radar(HTTP, as_redis(redis), Fetcher(fail={missing}))
    assert LATEST_KEY in redis.store
    assert FORECAST_RUN_KEY not in redis.store

    # The next run retries only what is missing and then completes the run.
    retry = Fetcher()
    await update_wx_radar(HTTP, as_redis(redis), retry)
    assert retry.calls == [missing]
    assert FORECAST_RUN_KEY in redis.store


@pytest.mark.usefixtures("reference")
async def test_failed_reference_frame_leaves_latest_unset() -> None:
    redis = FakeRedis()
    await update_wx_radar(HTTP, as_redis(redis), Fetcher(fail={REFERENCE}))
    assert LATEST_KEY not in redis.store


async def test_fetch_frame_rejects_non_png() -> None:
    class Response:
        status = 200
        content_type = "text/xml"

        async def __aenter__(self) -> Self:
            return self

        async def __aexit__(self, *_: object) -> None:
            return None

        async def read(self) -> bytes:
            return b"<error/>"

    class Http:
        def get(self, _url: str) -> Response:
            return Response()

    assert await wx_radar_utils.fetch_frame(cast("ClientSession", Http()), REFERENCE) is None


async def test_controller_lists_only_existing_frames_relative_to_latest() -> None:
    redis = FakeRedis()
    run = REFERENCE
    redis.store[LATEST_KEY] = b"2026-11-17T16:35:00Z"
    redis.store[FORECAST_RUN_KEY] = b"2026-11-17T16:30:00Z"  # previous run still current
    for time in observed_times(REFERENCE)[:3]:
        redis.store[obs_key(time)] = PNG
    prev_run = run - timedelta(minutes=5)
    for time in forecast_times(prev_run)[:3]:
        redis.store[forecast_key(prev_run, time)] = PNG

    result = await wx_radar_frames(cast("User", None), as_redis(redis))
    assert result.latest == REFERENCE
    assert [(f.offset, f.forecast) for f in result.frames] == [
        (-2, False),
        (-1, False),
        (0, False),
        # run 16:30 forecasts 16:35, 16:40, 16:45: the first is not after "now"
        (1, True),
        (2, True),
    ]
    assert result.frames[-1].url == (
        "/api/wx-radar/fcst/2026-11-17T16:30:00Z/2026-11-17T16:45:00Z.png"
    )


async def test_controller_without_data_returns_empty_list() -> None:
    result = await wx_radar_frames(cast("User", None), as_redis(FakeRedis()))
    assert result.latest is None
    assert result.frames == []


async def test_image_endpoint_is_immutable_and_404s() -> None:
    redis = FakeRedis()
    redis.store[obs_key(REFERENCE)] = PNG
    response = await wx_radar_observation("2026-11-17T16:35:00Z", as_redis(redis))
    assert response.body == PNG
    assert response.headers["cache-control"] == "public, max-age=86400, immutable"
    assert response.media_type == "image/png"

    for bad in ("2026-11-17T16:40:00Z", "not-a-time"):
        with pytest.raises(HTTPException) as err:
            _ = await wx_radar_observation(bad, as_redis(redis))
        assert err.value.status_code == 404


class FakeLock:
    def __init__(self, acquired: bool = True, release_error: Exception | None = None) -> None:
        super().__init__()
        self.acquired = acquired
        self.release_error = release_error
        self.released = False
        self.blocking: bool | None = None

    async def acquire(self, blocking: bool = True) -> bool:
        self.blocking = blocking
        return self.acquired

    async def release(self) -> None:
        self.released = True
        if self.release_error is not None:
            raise self.release_error


class LockingRedis:
    def __init__(self, lock: FakeLock) -> None:
        super().__init__()
        self._lock = lock
        self.timeout: float | None = None

    def lock(self, _name: str, timeout: float | None = None) -> FakeLock:
        self.timeout = timeout
        return self._lock


async def test_task_skips_the_update_while_the_lock_is_held(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    update = AsyncMock()
    monkeypatch.setattr("atciss.tasks.wx_radar.update_wx_radar", update)
    lock = FakeLock(acquired=False)
    await fetch_wx_radar.original_func(HTTP, cast("Redis", LockingRedis(lock)))
    update.assert_not_called()
    assert not lock.released


async def test_task_survives_a_lock_that_expired_during_the_update(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    update = AsyncMock()
    monkeypatch.setattr("atciss.tasks.wx_radar.update_wx_radar", update)
    lock = FakeLock(release_error=LockNotOwnedError("Cannot release a lock that's no longer owned"))
    await fetch_wx_radar.original_func(HTTP, cast("Redis", LockingRedis(lock)))
    update.assert_awaited_once()
    assert lock.released


async def test_expired_lock_does_not_hide_an_update_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    update = AsyncMock(side_effect=RuntimeError("DWD exploded"))
    monkeypatch.setattr("atciss.tasks.wx_radar.update_wx_radar", update)
    lock = FakeLock(release_error=LockNotOwnedError("expired"))
    with pytest.raises(RuntimeError, match="DWD exploded"):
        await fetch_wx_radar.original_func(HTTP, cast("Redis", LockingRedis(lock)))
