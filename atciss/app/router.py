"""Application configuration - root APIRouter."""

from fastapi import APIRouter

from .controllers import (
    ac_data,
    ad,
    admin,
    agreements,
    airspace,
    airway,
    aliases,
    app_config,
    areas,
    atis,
    auth,
    booking,
    ecfmp,
    gdpr,
    initials,
    loa,
    metar,
    navaid,
    notam,
    ready,
    sectorstatus,
    sigmet,
    taf,
    traffic,
    vatsim,
    wx_radar,
)

root_api_router = APIRouter(prefix="/api")

root_api_router.include_router(ready.router, tags=["monitoring"])
root_api_router.include_router(auth.router, tags=["user"])
root_api_router.include_router(ac_data.router, tags=["aircraft"])
root_api_router.include_router(ad.router, tags=["aerodrome"])
root_api_router.include_router(admin.router, tags=["admin"])
root_api_router.include_router(gdpr.router, tags=["admin"])
root_api_router.include_router(agreements.router, tags=["info"])
root_api_router.include_router(airspace.router, tags=["airspace"])
root_api_router.include_router(airway.router, tags=["airway"])
root_api_router.include_router(aliases.router, tags=["info"])
root_api_router.include_router(areas.router, tags=["airspace"])
root_api_router.include_router(atis.router, tags=["aerodrome"])
root_api_router.include_router(booking.router, tags=["vatsim"])
root_api_router.include_router(ecfmp.router, tags=["airspace"])
root_api_router.include_router(initials.router, tags=["user"])
root_api_router.include_router(loa.router, tags=["airspace"])
root_api_router.include_router(metar.router, tags=["wx"])
root_api_router.include_router(navaid.router, tags=["navaid"])
root_api_router.include_router(notam.router, tags=["notam"])
root_api_router.include_router(wx_radar.router, tags=["wx"])
root_api_router.include_router(sectorstatus.router, tags=["sectorstatus"])
root_api_router.include_router(sigmet.router, tags=["wx"])
root_api_router.include_router(taf.router, tags=["wx"])
root_api_router.include_router(traffic.router, tags=["vatsim"])
root_api_router.include_router(vatsim.router, tags=["vatsim"])
root_api_router.include_router(app_config.router, tags=["internal"])
