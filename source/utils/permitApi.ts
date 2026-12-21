import { fetchUtil, MethodE } from '#src/utils/fetchUtil.js';
import type { components } from '#src/lib/api/v1.js';
import type { AuthContextType } from '#src/components/AuthProvider.js';
import { getFactsApiUrl } from '#src/config.js';

interface PermitApiOptions {
  auth: AuthContextType;
  projectId?: string | undefined;
  envId?: string | undefined;
  apiKey?: string | undefined;
}

export function permitApi<T>(
  endpoint: string,
  { auth, projectId, envId, apiKey }: PermitApiOptions,
  method: MethodE = MethodE.GET,
  body?: object,
  queryParams?: Record<string, string>,
) {
  const baseUrl = `${getFactsApiUrl()}${
    auth.scope.project_id || projectId
  }/${auth.scope.environment_id || envId}`;

  const url = new URL(`${baseUrl}/${endpoint}`);
  if (queryParams) {
    Object.entries(queryParams).forEach(([key, value]) => {
      if (value) url.searchParams.append(key, value);
    });
  }

  return fetchUtil<T>(url.toString(), method, auth.authToken || apiKey, undefined, body);
}

export type UserData = components['schemas']['UserRead'];
type ListUsersResponse = components['schemas']['PaginatedResult_UserRead_'];

export interface RoleAssignmentResponse {
  user: string;
  role: string;
  tenant: string;
}

// Request interfaces ensure type safety across all API calls
export interface ListUsersRequest extends PermitApiOptions {
  page: number;
  perPage: number;
  all: boolean;
  includeResourceInstanceRoles: boolean;
  role?: string | undefined;
  tenant?: string | undefined;
}

export interface RoleAssignmentRequest extends PermitApiOptions {
  user: string;
  role: string;
  tenant: string;
}

// Centralized API client - single source of truth for all Permit.io API calls
export const usersApi = {
  async list(options: ListUsersRequest) {
    const endpoint = options.tenant
      ? `tenants/${encodeURIComponent(options.tenant)}/users`
      : 'users';
    const users: UserData[] = [];
    const keys = new Set<string>();
    let total: number | undefined;
    const firstPage = options.all ? 1 : options.page;
    for (let page = firstPage; ; page++) {
      const { data, success, error } = await permitApi<ListUsersResponse>(
        endpoint,
        options,
        MethodE.GET,
        undefined,
        {
          page: String(page),
          per_page: String(options.perPage),
          ...(options.role && { role: options.role }),
          ...(options.includeResourceInstanceRoles && { include_resource_instance_roles: 'true' }),
        },
      );
      if (!success) throw new Error(`Failed to fetch users on page ${page}: ${error}`);
      if (
        !data ||
        !Array.isArray(data.data) ||
        !Number.isSafeInteger(data.total_count) ||
        data.total_count < 0
      ) {
        throw new Error(`Invalid user list on page ${page}. Expected users and a total count.`);
      }
      if (options.all) {
        total ??= data.total_count;
        if (data.total_count !== total || users.length + data.data.length > total) {
          throw new Error(`User count changed on page ${page}. Retry to fetch all users.`);
        }
        for (const user of data.data) {
          if (!user?.key || keys.has(user.key)) {
            throw new Error(`Invalid or repeated user on page ${page}. Retry to fetch all users.`);
          }
          keys.add(user.key);
        }
      }
      users.push(...data.data);
      if (!options.all || users.length >= data.total_count) {
        const pageCount = data.page_count || Math.ceil(data.total_count / options.perPage);
        return { users, pageCount };
      }
      if (data.data.length === 0) {
        throw new Error(`Incomplete user list on page ${page}. Retry to fetch all users.`);
      }
    }
  },

  // Role assignment endpoints follow RBAC best practices
  assign: (options: RoleAssignmentRequest) =>
    permitApi<RoleAssignmentResponse>('role_assignments', options, MethodE.POST, {
      user: options.user,
      role: options.role,
      tenant: options.tenant,
    }),

  unassign: (options: RoleAssignmentRequest) =>
    permitApi<void>('role_assignments', options, MethodE.DELETE, {
      user: options.user,
      role: options.role,
      tenant: options.tenant,
    }),
};
