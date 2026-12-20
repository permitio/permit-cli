import React, { useCallback, useEffect, useState } from 'react';
import SelectOrganization from '#src/components/SelectOrganization.js';
import SelectProject from '#src/components/SelectProject.js';
import SelectEnvironment from '#src/components/SelectEnvironment.js';
import { useAuthApi } from '#src/hooks/useAuthApi.js';
import { useApiKeyApi } from '#src/hooks/useApiKeyApi.js';
import { useEnvironmentApi } from '#src/hooks/useEnvironmentApi.js';
import { useOrganisationApi } from '#src/hooks/useOrganisationApi.js';
import { Text } from 'ink';

export interface ActiveState {
  label: string;
  value: string;
}

interface Props {
  accessToken?: string;
  cookie?: string | null;
  workspace?: string | undefined;
  onComplete: (
    organisation: ActiveState,
    project: ActiveState,
    environment: ActiveState,
    secret: string,
  ) => void;
  onError: (error: string) => void;
}

const EnvironmentSelection: React.FC<Props> = ({
  accessToken,
  cookie,
  onComplete,
  onError,
  workspace,
}) => {
  const defaultActiveState: ActiveState = {
    label: '',
    value: '',
  };

  const [state, setState] = useState<
    'initial' | 'workspace' | 'project' | 'environment' | 'user-key' | 'done'
  >('initial');
  const [activeOrganization, setActiveOrganization] = useState<ActiveState>(defaultActiveState);
  const [activeProject, setActiveProject] = useState<ActiveState>(defaultActiveState);
  const [envCookie, setEnvCookie] = useState<string | undefined>();

  const isBrowserMode = Boolean(cookie);
  const { authSwitchOrgs } = useAuthApi();
  const { getEnvironment } = useEnvironmentApi();
  const { getOrg } = useOrganisationApi();
  const { getProjectEnvironmentApiKey, getApiKeyScope } = useApiKeyApi();

  const stableOnComplete = useCallback(onComplete, [onComplete]);
  const stableOnError = useCallback(onError, [onError]);

  useEffect(() => {
    // No need to verify scope on browser login
    if (cookie) {
      setState('workspace');
    } else {
      (async () => {
        const { data: scope, error, response } = await getApiKeyScope(accessToken);

        if (error || !scope) {
          const errorMsg =
            response.status === 401
              ? `Invalid ApiKey, ${error}`
              : `Error while getting scopes for the ApiKey: ${error}`;
          stableOnError(errorMsg);
          return;
        }
        if (scope.environment_id && scope.project_id) {
          setState('user-key');
          const { data: environment } = await getEnvironment(
            scope.project_id,
            scope.environment_id,
            accessToken,
            cookie,
          );
          const { data: organization } = await getOrg(scope.organization_id, accessToken, cookie);
          stableOnComplete(
            { label: organization?.name ?? '', value: organization?.id ?? '' },
            {
              label: '',
              value: environment?.project_id ?? '',
            },
            { label: environment?.name ?? '', value: environment?.id ?? '' },
            accessToken ?? '',
          );
        } else {
          setState('workspace');
        }
      })();
    }
  }, [
    accessToken,
    cookie,
    getApiKeyScope,
    getEnvironment,
    getOrg,
    stableOnError,
    stableOnComplete,
  ]);

  const handleSelectActiveOrganization = useCallback(
    async (organization: ActiveState) => {
      if (isBrowserMode) {
        const { headers, error } = await authSwitchOrgs(organization.value, accessToken, cookie);

        if (error) {
          stableOnError(`Error while selecting active workspace: ${error}`);
          return;
        }

        const newCookie = headers.getSetCookie()[0] ?? '';
        setEnvCookie(newCookie);
      }
      setActiveOrganization(organization);
      setState('project');
    },
    [accessToken, authSwitchOrgs, cookie, isBrowserMode, stableOnError],
  );

  const handleSelectActiveProject = useCallback((project: ActiveState) => {
    setActiveProject(project);
    setState('environment');
  }, []);

  const handleSelectActiveEnvironment = useCallback(
    async (environment: ActiveState) => {
      const { data: response, error } = await getProjectEnvironmentApiKey(
        environment.value,
        activeProject.value,
        cookie ?? '',
      );

      if (error || !response) {
        stableOnError(`Error while getting Environment Secret: ${error}`);
        return;
      }

      setState('done');
      stableOnComplete(activeOrganization, activeProject, environment, response.secret ?? '');
    },
    [
      activeOrganization,
      activeProject,
      cookie,
      getProjectEnvironmentApiKey,
      stableOnComplete,
      stableOnError,
    ],
  );

  return (
    <>
      {state === 'user-key' && <Text>User provided ApiKey has environment scope.</Text>}
      {state === 'workspace' && (
        <SelectOrganization
          accessToken={accessToken}
          cookie={cookie}
          onComplete={handleSelectActiveOrganization}
          onError={stableOnError}
          workspace={workspace}
        />
      )}

      {state === 'project' && (isBrowserMode ? envCookie : true) && (
        <SelectProject
          accessToken={accessToken}
          cookie={envCookie}
          onComplete={handleSelectActiveProject}
          onError={stableOnError}
        />
      )}

      {state === 'environment' && (isBrowserMode ? envCookie : true) && (
        <SelectEnvironment
          accessToken={accessToken}
          cookie={envCookie}
          activeProject={activeProject}
          onComplete={handleSelectActiveEnvironment}
          onError={stableOnError}
        />
      )}
    </>
  );
};

export default EnvironmentSelection;
