import React, { useCallback, useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import { ResourceInput } from '#src/components/policy/ResourceInput.js';
import { ActionInput } from '#src/components/policy/ActionsInput.js';
import { RoleInput } from '#src/components/policy/RoleInput.js';
import { useResourcesApi } from '#src/hooks/useResourcesApi.js';
import { useRolesApi } from '#src/hooks/useRolesApi.js';
import { useParseResources } from '#src/hooks/useParseResources.js';
import { useParseActions } from '#src/hooks/useParseActions.js';
import { useParseRoles } from '#src/hooks/useParseRoles.js';
import type { components } from '#src/lib/api/v1.js';

interface CreateSimpleWizardProps {
  presentResources?: string[] | undefined;
  presentActions?: string[] | undefined;
  presentRoles?: string[] | undefined;
  onComplete?: (resource: string, action: string) => void;
  onError?: (error: string) => void;
}

export default function CreateSimpleWizard({
  presentResources,
  presentActions,
  presentRoles,
  onComplete,
  onError,
}: CreateSimpleWizardProps) {
  // Parse preset values
  const parsedResources = useParseResources(presentResources);
  const parsedActions = useParseActions(presentActions);
  const parsedRoles = useParseRoles(presentRoles);

  // Track if preset data has been processed
  const [hasProcessedPresetData, setHasProcessedPresetData] = React.useState(false);

  // Initialize step based on preset values
  const getInitialStep = () => {
    if (presentResources && presentActions && presentRoles) return 'complete';
    if (presentResources && presentActions) return 'roles';
    if (presentResources) return 'actions';
    return 'resources';
  };

  const [step, setStep] = useState<'resources' | 'actions' | 'roles' | 'complete'>(
    getInitialStep(),
  );
  const [resources, setResources] =
    useState<components['schemas']['ResourceCreate'][]>(parsedResources);
  const [actions, setActions] =
    useState<Record<string, components['schemas']['ActionBlockEditable']>>(parsedActions);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'processing' | 'error' | 'success'>(
    presentResources && presentActions && presentRoles ? 'processing' : 'idle',
  );

  const { createBulkResources } = useResourcesApi();
  const { createBulkRoles, getExistingRoles } = useRolesApi();

  // Handle preset data processing

  // Handle completion or error states
  useEffect(() => {
    if (status === 'error') {
      if (onError) {
        onError(error || 'An unknown error occurred');
      } else {
        process.exit(1);
      }
    }

    if (status === 'success') {
      if (onComplete) {
        onComplete(resources[0]?.key || '', Object.keys(actions)[0] || '');
      } else {
        process.exit(0);
      }
    }
  }, [status, error, resources, actions, onComplete, onError]);

  const handleError = useCallback((requestError: string) => {
    setError(requestError);
    setStatus('error');
  }, []);

  const handleResourcesComplete = (resourceList: components['schemas']['ResourceCreate'][]) => {
    try {
      setResources(resourceList);
      setStep('actions');
    } catch (error_) {
      handleError(`Failed to process resources: ${(error_ as Error).message}`);
    }
  };

  const handleActionsComplete = (
    actionDefs: Record<string, components['schemas']['ActionBlockEditable']>,
  ) => {
    try {
      setActions(actionDefs);
      const updatedResources = resources.map(resource => ({
        ...resource,
        actions: actionDefs,
      }));
      setResources(updatedResources);
      setStep('roles');
    } catch (error_) {
      handleError(`Failed to process actions: ${(error_ as Error).message}`);
    }
  };

  const handleRolesComplete = useCallback(
    async (
      roles: components['schemas']['RoleCreate'][],
      resourcesToCreate?: components['schemas']['ResourceCreate'][],
    ) => {
      setStatus('processing');
      try {
        const existingRoles = await getExistingRoles();
        await createBulkResources(resourcesToCreate || resources, 'add');
        await createBulkRoles(roles, existingRoles);
        setStatus('success');
        setResources([]);
      } catch (error_) {
        handleError(`Failed to create policy: ${(error_ as Error).message}`);
        setResources([]);
      }
    },
    [createBulkResources, createBulkRoles, getExistingRoles, resources, handleError],
  );

  useEffect(() => {
    // Only process preset data once
    if (hasProcessedPresetData) return;

    const processPresetData = async () => {
      if (presentResources && presentActions && presentRoles) {
        try {
          const resourcesWithActions = parsedResources.map(resource => ({
            ...resource,
            actions: parsedActions,
          }));
          setResources(resourcesWithActions);
          setHasProcessedPresetData(true);
          await handleRolesComplete(parsedRoles, resourcesWithActions);
        } catch (error_) {
          handleError((error_ as Error).message);
        }
      } else if (presentResources && presentActions) {
        const resourcesWithActions = parsedResources.map(resource => ({
          ...resource,
          actions: parsedActions,
        }));
        setResources(resourcesWithActions);
        setHasProcessedPresetData(true);
      }
    };

    if (
      (presentResources && presentActions && presentRoles) ||
      (presentResources && presentActions)
    ) {
      processPresetData();
    }
  }, [presentResources, presentActions, presentRoles, parsedResources, parsedActions, parsedRoles]);

  return (
    <Box flexDirection="column" padding={1}>
      {status === 'processing' && <Text>Processing your request...</Text>}

      {status === 'error' && !onError && (
        <Box flexDirection="column">
          <Text color="red">[Error] {error}</Text>
        </Box>
      )}

      {status === 'success' && (
        <Box flexDirection="column">
          <Text color="green">[Success] Policy table created successfully</Text>
        </Box>
      )}

      {status === 'idle' && (
        <>
          {step === 'resources' && !presentResources && (
            <ResourceInput onComplete={handleResourcesComplete} />
          )}

          {step === 'actions' && !presentActions && (
            <ActionInput
              onComplete={handleActionsComplete}
              availableResources={resources.map(resource => resource.key)}
            />
          )}

          {step === 'roles' && !presentRoles && (
            <RoleInput
              availableActions={Object.keys(actions)}
              onComplete={handleRolesComplete}
              availableResources={resources.map(resource => resource.key)}
            />
          )}
        </>
      )}
    </Box>
  );
}
