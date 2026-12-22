import re
from dataclasses import dataclass
from datetime import datetime
from typing import Self

from pydantic import BaseModel, model_validator
from vatsim.types import Atis as VatsimAtis
from vatsim.types import Pilot

LDG_TKOF_RE = re.compile(r"\b(?:LDG|TKOF)\s(?:AND\s)?(?:RWYS?\s)?([0-9]{2}[LCR]?)\b")


class Atis(VatsimAtis):
    @model_validator(mode="after")
    def ldg_tkof_runways(self) -> Self:
        """Recognise "LDG 15 TKOF 23", which the library's "RWY ..." pattern misses."""
        if not self.runways_in_use and self.text_atis:
            self.runways_in_use = list(dict.fromkeys(LDG_TKOF_RE.findall(self.text_atis)))
        return self


@dataclass
class Traffic:
    callsign: str
    departure_icao: str
    departure: str
    destination_icao: str
    destination: str
    ac_type: str
    eta: datetime | None
    groundspeed: int

    def __lt__(self, other: "Traffic"):
        return self.eta < other.eta

    def __le__(self, other):
        return self.eta <= other.eta

    @classmethod
    def from_pilot(
        cls,
        pilot: Pilot,
        eta: datetime | None,
        dep: str | None,
        arr: str | None,
    ) -> "Traffic":
        return Traffic(
            callsign=pilot.callsign,
            departure_icao=pilot.flight_plan.departure,
            departure=dep or pilot.flight_plan.departure,
            destination_icao=pilot.flight_plan.arrival,
            destination=arr or pilot.flight_plan.arrival,
            ac_type=pilot.flight_plan.aircraft_short,
            groundspeed=pilot.groundspeed,
            eta=eta,
        )


class AerodromeTraffic(BaseModel):
    aerodrome: str
    arrivals: list[Traffic]
    departures: list[Traffic]
