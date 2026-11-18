import { useAppSelector } from "app/hooks"
import { DateTime } from "luxon"
import { useEffect, useState } from "react"
import { Pane, TileLayer } from "react-leaflet"
import { api } from "services/api"
import {
  selectDFSOnMap,
  selectWxRadarOnMap,
  selectLightning,
  selectOpenFlightmapsOnMap,
  selectSatelliteOnMap,
} from "services/mapSlice"
import { useColorMode } from "theme-ui"
import { WxRadarLayer } from "./WxRadarLayer"

export const BackgroundTiles = () => {
  const ofm = useAppSelector(selectOpenFlightmapsOnMap)
  const dfs = useAppSelector(selectDFSOnMap)
  const wxRadar = useAppSelector(selectWxRadarOnMap)
  const lightning = useAppSelector(selectLightning)
  const satellite = useAppSelector(selectSatelliteOnMap)
  const [colorMode] = useColorMode()
  const [cachebust, setCachebust] = useState(DateTime.now())

  const { data: appConfig } = api.endpoints.appConfig.useQuery()

  useEffect(() => {
    const interval = setInterval(() => {
      setCachebust(DateTime.now())
    }, 300000)

    return () => clearInterval(interval)
  }, [])

  return (
    <>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, &copy; <a href="https://carto.com/attributions">CARTO</a>'
        url={`https://{s}.basemaps.cartocdn.com/${
          colorMode === "default" ? "light" : "dark"
        }_nolabels/{z}/{x}/{y}.png?key=${appConfig?.cartoMapToken}`}
      />
      {satellite && (
        <TileLayer
          attribution="Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community"
          url="https://services.arcgisonline.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
        />
      )}
      {ofm && (
        <>
          <TileLayer
            attribution='&copy; <a href="https://www.openflightmaps.org">open flightmaps</a> contributors'
            url="https://nwy-tiles-api.prod.newaydata.com/tiles/{z}/{x}/{y}.jpg?path=latest/base/latest"
          />
          <TileLayer
            attribution='&copy; <a href="https://www.openflightmaps.org">open flightmaps</a> contributors'
            url="https://nwy-tiles-api.prod.newaydata.com/tiles/{z}/{x}/{y}.png?path=latest/aero/latest"
          />
        </>
      )}
      {dfs && (
        <TileLayer
          attribution='&copy; <a href="https://ais.dfs.de/pilotservice/service/aup/aup_edit_map.jsp">DFS, ICAO</a>'
          url="https://ais.dfs.de/static-maps/icao500/tiles/{z}/{x}/{y}.png"
        />
      )}
      {wxRadar && <WxRadarLayer />}
      {lightning && (
        <Pane name="lightning" style={{ zIndex: 370 }}>
          <TileLayer
            attribution="Lightning data © Lightningmaps.org and Blitzortung.org contributors CC-BY-SA 4.0"
            url={`https://tiles.lightningmaps.org/?x={x}&y={y}&z={z}&s=256&cachebust=${cachebust.toUnixInteger()}`}
          />
        </Pane>
      )}
    </>
  )
}
