from datetime import datetime

from pydantic import BaseModel


class WxRadarFrame(BaseModel):
    time: datetime
    # Steps relative to `latest`: negative are past observations, positive forecast.
    offset: int
    forecast: bool
    url: str


class WxRadarFrames(BaseModel):
    latest: datetime | None
    # [[south, west], [north, east]]
    bounds: tuple[tuple[float, float], tuple[float, float]]
    frames: list[WxRadarFrame]
