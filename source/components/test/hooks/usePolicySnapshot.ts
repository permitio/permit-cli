import { useRolesApi } from '#src/hooks/useRolesApi.js';
import type { RoleRead } from '#src/hooks/useRolesApi.js';
import { useTenantApi } from '#src/hooks/useTenantApi.js';
import type { CreateTenantBody, CreateUserBody } from '#src/hooks/useTenantApi.js';
import { useResourcesApi } from '#src/hooks/useResourcesApi.js';
import type { ResourceRead } from '#src/hooks/useResourcesApi.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import randomName from '@scaleway/random-name';
import type { GeneratePolicySnapshotProps } from '#src/components/test/GeneratePolicySnapshot.js';
import { useUserApi } from '#src/hooks/useUserApi.js';
import { saveFile } from '#src/utils/fileSaver.js';

interface RBACResource {
  type: string;
  tenant: string;
}

interface RBACConfig {
  user: string;
  action: string;
  resource: RBACResource;
  result: boolean;
}

interface ABACUser {
  key: string;
  attributes: Record<string, string>;
}

interface ABACResource {
  key: string;
  attributes: Record<string, string>;
}

interface ABACConfig {
  user: ABACUser;
  action: string;
  resource: ABACResource;
  result: boolean;
}

interface ReBACConfig {
  user: string;
  action: string;
  resource: string;
  result: boolean;
}

type AccessControlConfig = RBACConfig | ABACConfig | ReBACConfig;

interface DryUser {
  key: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
}

export const useGeneratePolicySnapshot = ({
  dryRun,
  models,
  path,
  isTestTenant = true,
}: GeneratePolicySnapshotProps) => {
  const { getRoles } = useRolesApi();
  const { createTenant } = useTenantApi();
  const { getResources } = useResourcesApi();
  const { createUser } = useUserApi();

  const [roles, setRoles] = useState<RoleRead[]>([]);
  const [error, setError] = useState<null | string>(null);
  const [state, setState] = useState<
    'roles' | 'rbac-tenant' | 'rbac-users' | 'rbac-generate' | 'resources' | 'done'
  >('roles');
  const [tenantId, setTenantId] = useState<string | undefined>();
  const [modelsGenerated, setModelsGenerated] = useState<number>(0);
  const [finalConfig, setFinalConfig] = useState<AccessControlConfig[]>([]);
  const resourcesRef = useRef<ResourceRead[]>([]);
  const [dryUsers, setDryUsers] = useState<DryUser[]>([]);
  const generatedUsersRBACRef = useRef<string[]>([]);
  const userRoleMappingRBACRef = useRef<Record<string, RoleRead[]>>({});
  const [createdUsers, setCreatedUsers] = useState<DryUser[]>([]);
  const buildUserInfoFromUsername = useCallback((user: string) => {
    const [firstName = '', lastName = ''] = user.split(' ');
    return {
      key: firstName + lastName,
      email: `${firstName + lastName}@gmail.com`,
      firstName,
      lastName,
    };
  }, []);

  const createDryUsers = useCallback(
    (usernames: string[], userRoleMappings: Record<string, RoleRead[]>) => {
      const result: DryUser[] = [];
      for (const user of usernames) {
        const { key, email, firstName, lastName } = buildUserInfoFromUsername(user);
        const dryUser: DryUser = {
          key,
          firstName,
          lastName,
          email,
          roles: userRoleMappings[user]?.map(role => role.key) ?? [],
        };
        result.push(dryUser);
      }
      setDryUsers(result);

      setState('rbac-generate');
    },
    [buildUserInfoFromUsername],
  );
  const createUserAndAttachRoles = useCallback(
    async (usernames: string[], userRoleMappings: Record<string, RoleRead[]>) => {
      if (usernames.length === 0) {
        setState('rbac-generate');
        return;
      }

      try {
        for (const user of usernames) {
          const { key, email, firstName, lastName } = buildUserInfoFromUsername(user);

          const userRoles = userRoleMappings[user] || [];

          const body: CreateUserBody = {
            key,
            first_name: firstName,
            last_name: lastName,
            email,
            attributes: {},
            role_assignments: userRoles.map(role => ({
              role: role.key,
              tenant: tenantId || 'default',
            })),
          };

          const result = await createUser(body);

          if (result.error) {
            setError(result.error);
            return;
          }
          setCreatedUsers(prev => [
            ...prev,
            {
              key: body.key,
              email: body.email ?? '',
              firstName: body.first_name ?? ' ',
              lastName: body.last_name ?? ' ',
              roles: body.role_assignments?.map(role => role.role) ?? [],
            },
          ]);
        }
        setState('rbac-generate');
      } catch (error_) {
        setError(error_ instanceof Error ? error_.message : String(error_));
      }
    },
    [buildUserInfoFromUsername, createUser, tenantId],
  );

  const fetchRoles = useCallback(async () => {
    const { data, error: requestError } = await getRoles();
    if (requestError || data === undefined) {
      setError(requestError);
      return;
    }
    const fetchedRoles = Array.isArray(data) ? data : data.data;
    if (fetchedRoles.length === 0) {
      setError('Environment has no Roles present');
      return;
    }
    setRoles(fetchedRoles);
    setState('rbac-tenant');
  }, [getRoles]);

  const fetchResources = useCallback(async () => {
    const { data, error: requestError } = await getResources();
    if (requestError) {
      setError(requestError);
      return;
    }
    resourcesRef.current = data as ResourceRead[];
    setState('rbac-users');
  }, [getResources]);

  const createNewTenant = useCallback(async () => {
    if (!isTestTenant) {
      setTenantId('default');
      setState('resources');
      return;
    }
    const name = `test-tenant-${randomName('', '')}`;

    setTenantId(name);
    const body: CreateTenantBody = {
      key: name,
      name,
      description: 'This is a tenant created by permit-cli for creating test users',
      attributes: {},
    };
    const { error: requestError } = await createTenant(body);
    if (requestError) {
      setError(requestError);
      return;
    }
    setState('resources');
  }, [createTenant, isTestTenant]);

  const generateRBACConfig = useCallback(() => {
    const config: RBACConfig[] = generatedUsersRBACRef.current.flatMap(user =>
      resourcesRef.current.flatMap(resource =>
        Object.entries(resource.actions).flatMap(([, action]) => {
          let result = false;
          userRoleMappingRBACRef.current[user]?.forEach(role => {
            result ||= role.permissions?.includes(`${resource.key}:${action.key}`) ?? false;
          });
          const { key } = buildUserInfoFromUsername(user);
          return {
            user: key,
            action: action.key ?? '',
            resource: { type: resource.key, tenant: tenantId ?? '' },
            result,
          };
        }),
      ),
    );

    setFinalConfig(prev => [...prev, ...config]);
    setModelsGenerated(prev => prev + 1);
  }, [buildUserInfoFromUsername, tenantId]);

  const saveConfigToPath = useCallback(async () => {
    // Write config as pretty JSON
    const json = JSON.stringify(
      dryRun ? { users: dryUsers, config: finalConfig } : { config: finalConfig },
      null,
      2,
    );
    const { error: requestError } = await saveFile(path ?? '', json);
    if (requestError) {
      setError(requestError);
      return;
    }
    setState('done');
  }, [dryRun, dryUsers, finalConfig, path]);

  const generateUsersAndRoleMapping = useCallback(() => {
    const generatedUsers: string[] = [];
    const userRoleMappingRBAC: Record<string, RoleRead[]> = {};
    const userNoAccess = randomName('', ' ');
    generatedUsers.push(userNoAccess);
    userRoleMappingRBAC[userNoAccess] = [];
    roles.forEach(role => {
      const userAllAccess = randomName('', ' ');
      generatedUsers.push(userAllAccess);
      userRoleMappingRBAC[userAllAccess] = [role];
    });
    generatedUsersRBACRef.current = [...generatedUsersRBACRef.current, ...generatedUsers];
    userRoleMappingRBACRef.current = userRoleMappingRBAC;
    return { generatedUsers, userRoleMappingRBAC };
  }, [roles]);

  // Check if we have generated all config.
  useEffect(() => {
    if (modelsGenerated === models.length) {
      if (path) {
        saveConfigToPath();
      } else {
        setTimeout(() => {
          setState('done');
        }, 1000);
      }
    }
  }, [models, modelsGenerated, path, saveConfigToPath]);

  // Step 1 : Get all roles and resources

  useEffect(() => {
    if (!models.includes('RBAC')) return;

    if (roles.length === 0 && state === 'roles') {
      fetchRoles();
    } else if (tenantId === undefined && state === 'rbac-tenant') {
      createNewTenant();
    } else if (resourcesRef.current.length === 0 && state === 'resources') {
      fetchResources();
    } else if (generatedUsersRBACRef.current.length === 0 && state === 'rbac-users') {
      const { generatedUsers, userRoleMappingRBAC } = generateUsersAndRoleMapping();
      if (dryRun) {
        createDryUsers(generatedUsers, userRoleMappingRBAC);
      } else {
        createUserAndAttachRoles(generatedUsers, userRoleMappingRBAC);
      }
    } else if (state === 'rbac-generate') {
      generateRBACConfig();
    }
  }, [
    createNewTenant,
    createDryUsers,
    createUserAndAttachRoles,
    dryRun,
    fetchResources,
    fetchRoles,
    generateRBACConfig,
    generateUsersAndRoleMapping,
    models,
    roles.length,
    state,
    tenantId,
  ]);

  return {
    state,
    error,
    roles,
    tenantId,
    finalConfig,
    dryUsers,
    createdUsers,
  };
};
