import { useEffect, useState } from "react"
import { Box, Button, Text } from "theme-ui"

export const RccPreview = ({ code }: { code: string | null }) => {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timeout = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timeout)
  }, [copied])

  return (
    <Box>
      <Text variant="label">Airport conditions</Text>
      <Box sx={{ p: 2, mt: 2, borderStyle: "inset" }}>
        <Box as="pre" sx={{ m: 0, whiteSpace: "pre-wrap" }}>
          {code ?? "No complete runway condition yet."}
        </Box>
      </Box>
      <Button
        variant="secondaryNav"
        sx={{ mt: 2 }}
        disabled={!code}
        onClick={() => {
          if (code) {
            void navigator.clipboard.writeText(code).then(() => setCopied(true))
          }
        }}
      >
        {copied ? "Copied" : "Copy"}
      </Button>
    </Box>
  )
}
