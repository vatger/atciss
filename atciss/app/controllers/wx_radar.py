from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from redis.asyncio import Redis

from atciss.app.controllers.auth import get_user
from atciss.app.models import User
from atciss.app.utils.redis import get_binary_redis
from atciss.app.utils.wx_radar import (
    BOUNDS,
    FORECAST_RUN_KEY,
    LATEST_KEY,
    STEP,
    forecast_key,
    forecast_times,
    format_time,
    obs_key,
    observed_times,
    parse_time,
)
from atciss.app.views.wx_radar import WxRadarFrame, WxRadarFrames

router = APIRouter()

# Image urls contain their time (and forecast run), so they never change.
IMAGE_HEADERS = {"Cache-Control": "public, max-age=86400, immutable"}


def _parse_path_time(value: str) -> datetime:
    time = parse_time(value)
    if time is None:
        raise HTTPException(status_code=404, detail="Unknown wx radar frame")

    return time


async def _read_time(redis: Redis, key: str) -> datetime | None:
    raw = await redis.get(key)
    return parse_time(raw)


@router.get("/wx-radar")
async def wx_radar_frames(
    _user: Annotated[User, Depends(get_user)],
    redis: Annotated[Redis, Depends(get_binary_redis)],
) -> WxRadarFrames:
    """List the wx radar frames currently available, relative to the newest observation."""
    latest = await _read_time(redis, LATEST_KEY)
    if latest is None:
        return WxRadarFrames(latest=None, bounds=BOUNDS, frames=[])
    run = await _read_time(redis, FORECAST_RUN_KEY)

    # Oldest first. Forecast frames come from the newest complete run, which can
    # lag one run behind `latest` for a few seconds; keep only times after "now".
    candidates: list[tuple[datetime, bool, str, str]] = [
        (time, False, obs_key(time), f"/api/wx-radar/obs/{format_time(time)}.png")
        for time in reversed(observed_times(latest))
    ]
    if run is not None:
        candidates.extend(
            (
                time,
                True,
                forecast_key(run, time),
                f"/api/wx-radar/fcst/{format_time(run)}/{format_time(time)}.png",
            )
            for time in forecast_times(run)
            if time > latest
        )

    async with redis.pipeline() as pipe:
        for _time, _forecast, key, _url in candidates:
            _ = pipe.exists(key)
        exists = await pipe.execute()

    frames = [
        WxRadarFrame(time=time, offset=round((time - latest) / STEP), forecast=forecast, url=url)
        for (time, forecast, _key, url), present in zip(candidates, exists, strict=True)
        if present
    ]
    return WxRadarFrames(latest=latest, bounds=BOUNDS, frames=frames)


async def _image(redis: Redis, key: str) -> Response:
    data = await redis.get(key)
    if data is None:
        raise HTTPException(status_code=404, detail="Wx radar frame not available")
    return Response(content=data, media_type="image/png", headers=IMAGE_HEADERS)


@router.get("/wx-radar/obs/{time}.png", response_class=Response)
async def wx_radar_observation(
    time: str,
    redis: Annotated[Redis, Depends(get_binary_redis)],
) -> Response:
    return await _image(redis, obs_key(_parse_path_time(time)))


@router.get("/wx-radar/fcst/{run}/{time}.png", response_class=Response)
async def wx_radar_forecast(
    run: str,
    time: str,
    redis: Annotated[Redis, Depends(get_binary_redis)],
) -> Response:
    return await _image(redis, forecast_key(_parse_path_time(run), _parse_path_time(time)))
