import React from "react";
import { Text } from "ink";
import { Spinner as InkSpinner } from "@inkjs/ui";

interface SpinnerProps {
  label?: string;
}

export function Spinner({ label = "Loading..." }: SpinnerProps) {
  return (
    <Text>
      <InkSpinner label={` ${label}`} />
    </Text>
  );
}
