import { useMemberApi } from '#src/hooks/useMemberApi.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render } from 'ink-testing-library';
import { Text } from 'ink';

globalThis.fetch = vi.fn();

describe('useMemberApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should invite a new member successfully', async () => {
    const TestComponent = () => {
      const { inviteNewMember } = useMemberApi();
      const body = {
        email: 'newmember@example.com',
        role: 'member',
      };

      vi.mocked(fetch).mockResolvedValueOnce(Response.json({ success: true }));

      const inviteMember = async () => {
        const { data: result } = await inviteNewMember(body, 'dummy_name', 'dummy_email');
        return result ? 'Member invited' : 'Failed to invite member';
      };
      const [result, setResult] = React.useState<string | null>(null);
      inviteMember().then(res => setResult(res));

      return <Text>{result}</Text>;
    };

    const { lastFrame } = render(<TestComponent />);
    await vi.waitFor(() => {
      expect(lastFrame()).toBe('Member invited');
    });
  });

  it('should handle failed member invitation', async () => {
    const TestComponent = () => {
      const { inviteNewMember } = useMemberApi();
      const body = {
        email: 'newmember@example.com',
        role: 'member',
      };

      vi.mocked(fetch).mockResolvedValueOnce(
        Response.json({ detail: 'Request failed' }, { status: 409 }),
      );

      const inviteMember = async () => {
        const { data: result } = await inviteNewMember(body, 'dummy_name', 'dummy_email');
        return result ? 'Member invited' : 'Failed to invite member';
      };
      const [result, setResult] = React.useState<string | null>(null);
      inviteMember().then(res => setResult(res));

      return <Text>{result}</Text>;
    };

    const { lastFrame } = render(<TestComponent />);
    await vi.waitFor(() => {
      expect(lastFrame()).toBe('Failed to invite member');
    });
  });
});
