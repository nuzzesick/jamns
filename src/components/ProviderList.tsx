import React from "react";
import { Box, Text } from "ink";
import type { WatchProviders, WatchProvider } from "../types/index.js";

interface ProviderListProps {
  providers: WatchProviders;
}

function ProviderBadge({ provider }: { provider: WatchProvider }) {
  return (
    <Text color="green" bold>
      {provider.providerName}
    </Text>
  );
}

export function ProviderList({ providers }: ProviderListProps) {
  const hasFlatrate = providers.flatrate.length > 0;
  const hasRent = providers.rent.length > 0;
  const hasBuy = providers.buy.length > 0;
  const hasAny = hasFlatrate || hasRent || hasBuy;

  if (!hasAny) {
    return (
      <Box>
        <Text dimColor>No streaming providers found in your region.</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" gap={0}>
      {hasFlatrate && (
        <Box>
          <Text color="green" bold>
            Stream:{" "}
          </Text>
          {providers.flatrate.map((p, i) => (
            <Text key={p.providerId}>
              <ProviderBadge provider={p} />
              {i < providers.flatrate.length - 1 ? (
                <Text dimColor>, </Text>
              ) : null}
            </Text>
          ))}
        </Box>
      )}
      {hasRent && (
        <Box>
          <Text color="yellow" bold>
            Rent:{" "}
          </Text>
          {providers.rent.map((p, i) => (
            <Text key={p.providerId}>
              {p.providerName}
              {i < providers.rent.length - 1 ? ", " : ""}
            </Text>
          ))}
        </Box>
      )}
      {hasBuy && (
        <Box>
          <Text color="blue" bold>
            Buy:{" "}
          </Text>
          {providers.buy.map((p, i) => (
            <Text key={p.providerId}>
              {p.providerName}
              {i < providers.buy.length - 1 ? ", " : ""}
            </Text>
          ))}
        </Box>
      )}
      {providers.link && (
        <Text dimColor>Powered by JustWatch</Text>
      )}
    </Box>
  );
}
