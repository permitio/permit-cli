import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render } from 'ink-testing-library';
import { Text } from 'ink';
import type { RoleAssignmentCreate } from '#src/hooks/useRolesApi.js';
import { useRolesApi } from '#src/hooks/useRolesApi.js';

globalThis.fetch = vi.fn();

describe('useRolesApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should get roles', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json([
        { id: 'role-1', name: 'Admin' },
        { id: 'role-2', name: 'Editor' },
      ]),
    );

    const TestComponent = () => {
      const { getRoles } = useRolesApi();
      const [result, setResult] = React.useState<string | null>(null);

      React.useEffect(() => {
        getRoles().then((res: any) => {
          setResult(res.data.map((role: any) => role.name).join(', '));
        });
      }, []);

      return <Text>{result}</Text>;
    };

    const { lastFrame } = render(<TestComponent />);
    await vi.waitFor(() => {
      expect(lastFrame()).toBe('Admin, Editor');
    });
  });

  it.each(['with', 'without'])('reads paginated roles %s Content-Length', async mode => {
    const body = JSON.stringify({
      data: [{ key: 'editor' }, { key: 'admin' }],
      total_count: 2,
      page_count: 1,
    });
    const headers = new Headers({ 'Content-Type': 'application/json' });
    if (mode === 'with') headers.set('Content-Length', String(Buffer.byteLength(body)));
    vi.mocked(fetch).mockResolvedValueOnce(new Response(body, { headers }));

    const TestComponent = () => {
      const { getExistingRoles } = useRolesApi();
      const [roles, setRoles] = React.useState(new Set<string>());
      React.useEffect(() => {
        void getExistingRoles().then(setRoles);
      }, [getExistingRoles]);
      return <Text>{[...roles].join(', ')}</Text>;
    };

    const { lastFrame } = render(<TestComponent />);
    await vi.waitFor(() => expect(lastFrame()).toBe('editor, admin'));
  });

  it('should assign roles', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({
        success: true,
      }),
    );

    const TestComponent = () => {
      const { assignRoles } = useRolesApi();
      const [result, setResult] = React.useState<string | null>(null);

      React.useEffect(() => {
        const body: RoleAssignmentCreate[] = [
          { user: 'user-1', role: 'role-1' },
          { user: 'user-2', role: 'role-2' },
        ];
        assignRoles(body).then(() => {
          setResult('roles assigned');
        });
      }, []);

      return <Text>{result}</Text>;
    };

    const { lastFrame } = render(<TestComponent />);
    await vi.waitFor(() => {
      expect(lastFrame()).toBe('roles assigned');
    });
  });
});
