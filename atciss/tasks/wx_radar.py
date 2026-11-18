import asyncio
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Annotated

from aiohttp import ClientSession
from fastapi import Depends
from loguru import logger
from redis.asyncio import Redis
from redis.exceptions import LockError

from atciss.app.utils import get_aiohttp_client
from atciss.app.utils.redis import get_binary_redis
from atciss.app.utils.wx_radar import (
    FORECAST_RUN_KEY,
    FORECAST_TTL_SECONDS,
    LATEST_KEY,
    LOCK_KEY,
    OBS_TTL_SECONDS,
    fetch_frame,
    fetch_reference_time,
    forecast_key,
    forecast_times,
    format_time,
    obs_key,
    observed_times,
)
from atciss.tkq import broker

CONCURRENT_REQUESTS = 4
LOCK_TIMEOUT_SECONDS = 600

FrameFetcher = Callable[[ClientSession, datetime], Awaitable[bytes | None]]


async def update_wx_radar(
    http_client: ClientSession,
    redis: Redis,
    fetch: FrameFetcher = fetch_frame,
) -> None:
    """Store the newest wx radar frames in Redis, skipping already existing."""
    reference = await fetch_reference_time(http_client)
    if reference is None:
        return

    semaphore = asyncio.Semaphore(CONCURRENT_REQUESTS)

    async def ensure(key: str, time: datetime, ttl: int) -> bool:
        if await redis.exists(key):
            return True
        async with semaphore:
            data = await fetch(http_client, time)
        if data is None:
            return False
        _ = await redis.set(key, data, ex=ttl)
        return True

    # The newest observation, so clients see "now" as early as possible.
    if await ensure(obs_key(reference), reference, OBS_TTL_SECONDS):
        _ = await redis.set(LATEST_KEY, format_time(reference), ex=OBS_TTL_SECONDS)

    forecast = await asyncio.gather(
        *(
            ensure(forecast_key(reference, time), time, FORECAST_TTL_SECONDS)
            for time in forecast_times(reference)
        )
    )
    if all(forecast):
        _ = await redis.set(FORECAST_RUN_KEY, format_time(reference), ex=FORECAST_TTL_SECONDS)
    else:
        logger.warning(f"Wx radar: {forecast.count(False)} forecast frames missing, not applied")

    history = await asyncio.gather(
        *(ensure(obs_key(time), time, OBS_TTL_SECONDS) for time in observed_times(reference)[1:])
    )
    logger.info(
        f"Wx radar: reference {format_time(reference)}, "
        f"{history.count(False)} history frames missing"
    )


@broker.task(schedule=[{"cron": "*/1 * * * *"}])
async def fetch_wx_radar(
    http_client: Annotated[ClientSession, Depends(get_aiohttp_client)],
    redis: Annotated[Redis, Depends(get_binary_redis)],
) -> None:
    """Periodically fetch wx radar observations and nowcast frames from DWD."""
    lock = redis.lock(LOCK_KEY, timeout=LOCK_TIMEOUT_SECONDS)
    if not await lock.acquire(blocking=False):
        logger.info("Wx radar: still locked, skipping")
        return
    try:
        await update_wx_radar(http_client, redis)
    finally:
        try:
            await lock.release()
        except LockError:
            # The run outlived the lock timeout, so the lock has expired (or
            # belongs to a newer run). That must not fail the task or hide an
            # error raised by the update itself.
            logger.warning("Wx radar: update outlived its lock, not releasing it")
