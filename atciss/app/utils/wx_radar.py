"""Wx radar (DWD precipitation): frame times, Redis keys and image fetching."""

import re
from datetime import UTC, datetime, timedelta
from urllib.parse import urlencode

from aiohttp import ClientError, ClientSession
from loguru import logger

from atciss.config import settings

LAYER = "dwd:Niederschlagsradar"
# Extent of the DWD layer (EPSG:3857) and the same area as Leaflet bounds
# ([[south, west], [north, east]]).
BBOX_3857 = (162893.979, 5729950.329, 2085194.005, 7602217.193)
BOUNDS = ((45.6846, 1.4633), (56.2194, 18.7316))

STEP = timedelta(minutes=5)
HISTORY = timedelta(hours=6)
FORECAST = timedelta(hours=2)

OBS_TTL_SECONDS = 7 * 3600
FORECAST_TTL_SECONDS = 30 * 60

LATEST_KEY = "wx-radar:latest"
FORECAST_RUN_KEY = "wx-radar:fcst-run"
LOCK_KEY = "wx-radar:lock"

TIME_FORMAT = "%Y-%m-%dT%H:%M:%SZ"

_DIMENSION_TAG_RE = re.compile(r"<Dimension\b([^>]*)>")
_ATTRIBUTE_RE = re.compile(r'([\w:.-]+)\s*=\s*"([^"]*)"')


def format_time(time: datetime) -> str:
    return time.astimezone(UTC).strftime(TIME_FORMAT)


def parse_time(value: bytes | str | None) -> datetime | None:
    if value is None:
        return None
    try:
        return datetime.strptime(
            value if isinstance(value, str) else value.decode(), TIME_FORMAT
        ).replace(tzinfo=UTC)
    except ValueError:
        return None


def obs_key(time: datetime) -> str:
    return f"wx-radar:obs:{format_time(time)}"


def forecast_key(run: datetime, time: datetime) -> str:
    return f"wx-radar:fcst:{format_time(run)}:{format_time(time)}"


def parse_reference_time(capabilities: str) -> datetime | None:
    """Newest observation / nowcast run, from the layer's GetCapabilities."""
    for tag in _DIMENSION_TAG_RE.finditer(capabilities):
        # Read the attributes independently, so their order does not matter.
        attributes = dict(_ATTRIBUTE_RE.findall(tag.group(1)))
        if attributes.get("name") != "REFERENCE_TIME":
            continue
        try:
            parsed = datetime.fromisoformat(attributes.get("default", ""))
        except ValueError:
            return None
        # A time without a zone is UTC, not the host's local time.
        return parsed.replace(tzinfo=UTC) if parsed.tzinfo is None else parsed.astimezone(UTC)
    return None


def observed_times(reference: datetime) -> list[datetime]:
    """Observation frames, newest first, from the reference back over the history."""
    count = HISTORY // STEP
    return [reference - STEP * i for i in range(count + 1)]


def forecast_times(reference: datetime) -> list[datetime]:
    """Nowcast frames after the reference, oldest first."""
    count = FORECAST // STEP
    return [reference + STEP * i for i in range(1, count + 1)]


def get_map_url(time: datetime) -> str:
    min_x, min_y, max_x, max_y = BBOX_3857
    width = settings.WX_RADAR_IMAGE_WIDTH
    height = round(width * (max_y - min_y) / (max_x - min_x))
    query = urlencode({
        "service": "WMS",
        "version": "1.1.1",
        "request": "GetMap",
        "layers": LAYER,
        "styles": "",
        "srs": "EPSG:3857",
        "bbox": f"{min_x},{min_y},{max_x},{max_y}",
        "width": width,
        "height": height,
        "format": "image/png",
        "transparent": "true",
        "time": time.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
    })
    return f"{settings.WX_RADAR_WMS_URL}?{query}"


async def fetch_reference_time(http_client: ClientSession) -> datetime | None:
    try:
        async with http_client.get(settings.WX_RADAR_CAPABILITIES_URL) as res:
            if res.status != 200:
                logger.warning(f"Wx radar: GetCapabilities returned {res.status}")
                return None
            reference = parse_reference_time(await res.text())
    except (ClientError, TimeoutError) as e:
        logger.warning(f"Wx radar: GetCapabilities failed: {e!r}")
        return None
    if reference is None:
        logger.warning("Wx radar: no REFERENCE_TIME in GetCapabilities")
    return reference


async def fetch_frame(http_client: ClientSession, time: datetime) -> bytes | None:
    """Fetch one wx radar image; DWD answers errors with XML and status 200."""
    try:
        async with http_client.get(get_map_url(time)) as res:
            if res.status != 200 or res.content_type != "image/png":
                logger.warning(
                    f"Wx radar: {format_time(time)} returned {res.status} {res.content_type}"
                )
                return None
            return await res.read()
    except (ClientError, TimeoutError) as e:
        logger.warning(f"Wx radar: fetching {format_time(time)} failed: {e!r}")
        return None
