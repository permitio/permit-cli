import React, { useState } from 'react';
import SelectInput from 'ink-select-input';
import { Box, Text } from 'ink';
import SimplePolicyCreation from '#src/components/policy/CreateSimpleWizard.js';
import TemplatePolicyCreation from '#src/components/env/template/ApplyComponent.js';

interface Props {
  onComplete: (action: string, resource: string) => void;
  onError: (error: string) => void;
}

export default function PolicyStepComponent({ onComplete, onError }: Props) {
  const [step, setStep] = useState<'template' | 'simple'>();
  if (step) {
    const Wizard = step === 'simple' ? SimplePolicyCreation : TemplatePolicyCreation;
    return (
      <Wizard onComplete={(resource, action) => onComplete(action, resource)} onError={onError} />
    );
  }

  return (
    <Box flexDirection="column">
      <Text>Policy Setup: </Text>
      <SelectInput
        items={[
          { label: 'Create a simple policy', value: 'simple' },
          { label: 'Use a template (requires local Terraform, auto-approved)', value: 'template' },
        ]}
        onSelect={item => setStep(item.value === 'simple' ? 'simple' : 'template')}
      />
    </Box>
  );
}
