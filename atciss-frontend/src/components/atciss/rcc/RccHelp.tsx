import { RccRcam } from "components/atciss/rcc/RccRcam"
import { Box, Flex, Image, Text } from "theme-ui"

export const RccHelp = () => (
  <Flex sx={{ flexDirection: "column", gap: 2 }}>
    <details>
      <Text as="summary" variant="label">
        What is the difference between easy and advanced mode?
      </Text>
      <Box sx={{ p: 2 }}>
        Advanced mode lets you set the runway condition code, deposit and
        coverage for each third of the runway yourself. Only use it if you have
        reliable input data.
      </Box>
    </details>
    <details>
      <Text as="summary" variant="label">
        How do I choose the condition in easy mode?
      </Text>
      <Box sx={{ p: 2 }}>
        <Text as="p">
          Use the latest METARs to determine the precipitation. You can also
          check the real-world D-ATIS, but this data might be outdated. Select
          the surface condition as follows:
        </Text>
        <Box as="ul">
          <li>Dry = RWYCC 6 = no precipitation</li>
          <li>Wet = RWYCC 5 = RA, DZ or BR</li>
          <li>Snow = RWYCC 5 = SN, SG</li>
          <li>Slippery Wet = RWYCC 3 = PL, GR, GS</li>
        </Box>
        <Text as="p">
          For RWYCCs below 3, use advanced mode. Precipitation on the runway
          usually means RWYCC 5; lower values are possible but unlikely.
        </Text>
      </Box>
    </details>
    <details>
      <Text as="summary" variant="label">
        How do I put the RWYCC in my ATIS?
      </Text>
      <Box sx={{ p: 2 }}>
        <Image
          src="/img/rcc-vatis-example.png"
          alt="vATIS airport conditions field"
          sx={{ maxWidth: "100%", width: "28em" }}
        />
      </Box>
    </details>
    <details>
      <Text as="summary" variant="label">
        Still unsure? Use the runway condition assessment matrix (RCAM).
      </Text>
      <Box sx={{ p: 2 }}>
        <RccRcam />
      </Box>
    </details>
  </Flex>
)
