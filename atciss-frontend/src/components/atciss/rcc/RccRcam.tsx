import { Box, Text } from "theme-ui"

interface RcamRow {
  code: number
  surfaces: { heading?: string; items: string[] }[]
  deceleration: string
  braking: string
}

const rows: RcamRow[] = [
  {
    code: 6,
    surfaces: [{ items: ["DRY"] }],
    deceleration: "-",
    braking: "-",
  },
  {
    code: 5,
    surfaces: [
      {
        items: [
          "FROST",
          "WET (The runway surface is covered by any visible dampness or water up to and including 3 mm depth)",
        ],
      },
      {
        heading: "Up to and including 3 mm depth:",
        items: ["SLUSH", "DRY SNOW", "WET SNOW"],
      },
    ],
    deceleration:
      "Braking deceleration is normal for the wheel braking effort applied AND directional control is normal.",
    braking: "GOOD",
  },
  {
    code: 4,
    surfaces: [
      {
        heading: "-15 °C and lower outside air temperature:",
        items: ["COMPACTED SNOW"],
      },
    ],
    deceleration:
      "Braking deceleration OR directional control is between Good and Medium.",
    braking: "GOOD TO MEDIUM",
  },
  {
    code: 3,
    surfaces: [
      {
        items: [
          'WET ("slippery wet" runway)',
          "DRY SNOW or WET SNOW (any depth) ON TOP OF COMPACTED SNOW",
        ],
      },
      {
        heading: "More than 3 mm depth:",
        items: ["DRY SNOW", "WET SNOW"],
      },
      {
        heading: "Higher than -15 °C outside air temperature¹:",
        items: ["COMPACTED SNOW"],
      },
    ],
    deceleration:
      "Braking deceleration is noticeably reduced for the wheel braking effort applied OR directional control is noticeably reduced.",
    braking: "MEDIUM",
  },
  {
    code: 2,
    surfaces: [
      {
        heading: "More than 3 mm depth of water or slush:",
        items: ["STANDING WATER", "SLUSH"],
      },
    ],
    deceleration:
      "Braking deceleration OR directional control is between Medium and Poor.",
    braking: "MEDIUM TO POOR",
  },
  {
    code: 1,
    surfaces: [{ items: ["ICE²"] }],
    deceleration:
      "Braking deceleration is significantly reduced for the wheel braking effort applied OR directional control is significantly reduced.",
    braking: "POOR",
  },
  {
    code: 0,
    surfaces: [
      {
        items: [
          "WET ICE²",
          "WATER ON TOP OF COMPACTED SNOW²",
          "DRY SNOW or WET SNOW ON TOP OF ICE²",
        ],
      },
    ],
    deceleration:
      "Braking deceleration is minimal to non-existent for the wheel braking effort applied OR directional control is uncertain.",
    braking: "LESS THAN POOR",
  },
]

export const RccRcam = () => (
  <Box>
    <Box sx={{ overflowX: "auto", mt: 2 }}>
      <Box
        as="table"
        sx={{
          // Separate borders: the global zebra striping (`tr:nth-child(even)`
          // in index.css) uses backdrop-filter, which paints over collapsed
          // borders and hides the inner ones.
          borderCollapse: "separate",
          borderSpacing: 0,
          borderTop: "1px solid",
          borderLeft: "1px solid",
          borderColor: "darkshadow",
          "th, td": {
            borderRight: "1px solid",
            borderBottom: "1px solid",
            borderColor: "darkshadow",
            p: 2,
            textAlign: "left",
            verticalAlign: "top",
          },
          ul: { m: 0, pl: 3 },
          ".downgrade": { backgroundColor: "secondary", color: "text" },
        }}
      >
        <thead>
          <tr>
            <th colSpan={2}>Assessment criteria</th>
            <th colSpan={2} className="downgrade">
              Downgrade assessment criteria
            </th>
          </tr>
          <tr>
            <th>Runway condition code</th>
            <th>Runway surface description</th>
            <th className="downgrade">
              Aeroplane deceleration or directional control observation
            </th>
            <th className="downgrade">Pilot report of runway braking action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ code, surfaces, deceleration, braking }) => (
            <tr key={code}>
              <th scope="row">{code}</th>
              <td>
                {surfaces.map(({ heading, items }) => (
                  <Box key={heading ?? items.join()}>
                    {heading && (
                      <Text sx={{ fontStyle: "italic", fontWeight: "bold" }}>
                        {heading}
                      </Text>
                    )}
                    <ul>
                      {items.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </Box>
                ))}
              </td>
              <td className="downgrade">{deceleration}</td>
              <td className="downgrade">{braking}</td>
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
    <Text as="p" sx={{ fontSize: 1, mb: 0 }}>
      ¹ Runway surface temperature should preferably be used where available.
      <br />² The aerodrome operator may assign a higher runway condition code
      (but no higher than code 3) for each third of the runway, provided the
      procedure in 2.1.3.15 is followed.
    </Text>
  </Box>
)
