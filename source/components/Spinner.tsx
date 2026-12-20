import React from 'react';
import { Text } from 'ink';
import type { UseSpinnerProps } from '@inkjs/ui';
import { useSpinner } from '@inkjs/ui';

// Many prompts nest this spinner in Text, where Ink disallows a Box.
export default function Spinner(props: UseSpinnerProps) {
  const { frame } = useSpinner(props);
  return <Text>{frame}</Text>;
}
