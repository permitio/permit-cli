import React, { useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import type { infer as zInfer } from 'zod';
import type { options } from '#src/commands/api/users/list.js';
import { useAuth } from '#src/components/AuthProvider.js';
import TableComponent from '#src/components/ui/Table.js';
import Spinner from '#src/components/Spinner.js';
import { usersApi } from '#src/utils/permitApi.js';
import type { UserData } from '#src/utils/permitApi.js';

interface Props {
  options: zInfer<typeof options>;
}

type ListState =
  | { status: 'processing' }
  | { status: 'done'; rows: object[]; count: number; pageCount: number }
  | { status: 'error'; message: string };

const MAX_KEY_LENGTH = 7;
const headers = ['#', 'key', 'email', 'first_name', 'last_name', 'tenant', 'roles'];

const truncateKey = (key: string, expand = false) => {
  if (expand) return key;
  return key.length > MAX_KEY_LENGTH ? `${key.slice(0, MAX_KEY_LENGTH)}...` : key;
};

function userRows(user: UserData, index: number, options: Props['options']) {
  const offset = options.all ? 0 : (options.page - 1) * options.perPage;
  const fields = {
    '#': offset + index + 1,
    key: truncateKey(user.key, options.expandKey),
    email: user.email,
    first_name: user.first_name,
    last_name: user.last_name,
  };
  const tenants = user.associated_tenants ?? [];
  const tenantRoles = tenants.flatMap(tenant =>
    (tenant.roles ?? []).map(role => ({ tenant: tenant.tenant, role })),
  );
  const roles = tenantRoles.length > 0 ? tenantRoles : (user.roles ?? []);

  if (!options.includeResourceInstanceRoles) {
    return roles.length > 0
      ? roles.map(({ tenant, role }) => ({
          ...fields,
          tenant: truncateKey(tenant, options.expandKey),
          roles: role,
        }))
      : [{ ...fields, tenant: '', roles: '' }];
  }

  const rows = roles.map(({ tenant, role }) => ({ ...fields, tenant, roles: role, instance: '' }));
  for (const tenant of tenants) {
    for (const grant of tenant.resource_instance_roles ?? []) {
      rows.push({
        ...fields,
        tenant: tenant.tenant,
        roles: grant.role,
        instance: `${grant.resource}:${grant.resource_instance}`,
      });
    }
  }
  return rows.length > 0 ? rows : [{ ...fields, tenant: '', roles: '', instance: '' }];
}

export default function PermitUsersListComponent({ options }: Props) {
  const auth = useAuth();
  const [state, setState] = useState<ListState>({ status: 'processing' });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { users, pageCount } = await usersApi.list({ ...options, auth });
        const rows = users.flatMap((user, index) => userRows(user, index, options));
        setState({ status: 'done', rows, count: users.length, pageCount });
      } catch (error) {
        process.exitCode = 1;
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    };
    void fetchData();
  }, [options, auth]);

  if (state.status === 'processing') return <Spinner type="dots" />;
  if (state.status === 'error') return <Text color="red">✗ Error: {state.message}</Text>;
  if (state.count === 0) return <Text>No users found.</Text>;

  return (
    <Box flexDirection="column">
      <Text>
        Showing {state.count} items
        {options.all ? ' | All items' : ` | Page ${options.page}`} | Total Pages: {state.pageCount}
      </Text>
      <TableComponent
        data={state.rows}
        headers={options.includeResourceInstanceRoles ? [...headers, 'instance'] : headers}
        headersHexColor="#89CFF0"
      />
    </Box>
  );
}
