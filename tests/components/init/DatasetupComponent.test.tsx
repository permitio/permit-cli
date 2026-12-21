import React from 'react';
import { Text } from 'ink';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DataSetupComponent from '#src/components/init/DataSetupComponent.js';
import SyncUser from '#src/components/api/sync/APISyncUserComponent.js';
import GenerateUsers from '#src/components/init/GenerateUsersComponent.js';
import { selectNext } from '#tests/utils/selectNext.js';
import { writeInput } from '#tests/utils/writeInput.js';

vi.mock('#src/components/api/sync/APISyncUserComponent.js', () => ({
  default: vi.fn(() => <Text>Manual user</Text>),
}));

vi.mock('#src/components/init/GenerateUsersComponent.js', () => ({
  default: vi.fn(() => <Text>Generated users</Text>),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function setup() {
  const onComplete = vi.fn();
  const onError = vi.fn();
  const view = render(<DataSetupComponent onComplete={onComplete} onError={onError} />);
  return { ...view, onComplete, onError };
}

async function chooseManual(view: ReturnType<typeof setup>) {
  await writeInput(view.stdin, '\r');
  await vi.waitFor(() =>
    expect(view.lastFrame()).toContain('How many users do you want to create'),
  );
}

async function enterCount(view: ReturnType<typeof setup>, value: string) {
  await chooseManual(view);
  await writeInput(view.stdin, value);
  await vi.waitFor(() => expect(view.lastFrame()).toContain(value));
  await writeInput(view.stdin, '\r');
}

async function chooseGenerate(view: ReturnType<typeof setup>) {
  await selectNext(view, 'Interactively create users', 'Generate users');
  await vi.waitFor(() => expect(view.lastFrame()).toContain('Generated users'));
  return vi.mocked(GenerateUsers).mock.lastCall![0];
}

describe('DataSetupComponent', () => {
  it('offers manual and generated users', () => {
    const { lastFrame } = setup();
    expect(lastFrame()).toContain('Data Setup:');
    expect(lastFrame()).toContain('Interactively create users');
    expect(lastFrame()).toContain('Generate users');
  });

  it('asks for a count before creating users', async () => {
    const view = setup();
    await chooseManual(view);
    expect(SyncUser).not.toHaveBeenCalled();
  });

  it('skips the manual form when generating users', async () => {
    const view = setup();
    await chooseGenerate(view);
    expect(SyncUser).not.toHaveBeenCalled();
  });

  it.each(['0', 'abc'])('rejects the invalid count %s', async value => {
    const view = setup();
    await enterCount(view, value);
    await vi.waitFor(() => expect(view.onError).toHaveBeenCalledWith('Invalid user count'));
    expect(SyncUser).not.toHaveBeenCalled();
  });

  it('propagates a user creation error after accepting a valid count', async () => {
    const view = setup();
    await enterCount(view, '1');
    await vi.waitFor(() => expect(view.lastFrame()).toContain('Creating User 1 of 1'));
    vi.mocked(SyncUser).mock.lastCall![0].onError!('User creation failed');
    await vi.waitFor(() => expect(view.onError).toHaveBeenCalledWith('User creation failed'));
    expect(view.onComplete).not.toHaveBeenCalled();
  });

  it('waits for generation to finish before reporting completion', async () => {
    const view = setup();
    await chooseGenerate(view);
    expect(view.onComplete).not.toHaveBeenCalled();
    expect(view.onError).not.toHaveBeenCalled();
  });

  it('reports the generated user and all user IDs', async () => {
    const view = setup();
    const generator = await chooseGenerate(view);
    const user = {
      userId: 'generated-user',
      firstName: 'Generated',
      lastName: 'User',
      email: 'generated@example.com',
      users: ['generated-user', 'additional-user'],
    };
    generator.onComplete(user);
    await vi.waitFor(() => expect(view.onComplete).toHaveBeenCalledWith(user));
  });

  it('propagates generation errors', async () => {
    const view = setup();
    const generator = await chooseGenerate(view);
    generator.onError('Generation failed');
    await vi.waitFor(() => expect(view.onError).toHaveBeenCalledWith('Generation failed'));
    expect(view.onComplete).not.toHaveBeenCalled();
  });

  it('unmounts after completing once', async () => {
    const view = setup();
    const generator = await chooseGenerate(view);
    generator.onComplete({ userId: 'test-user', users: ['test-user'] });
    await vi.waitFor(() => expect(view.onComplete).toHaveBeenCalledOnce());
    view.unmount();
    expect(view.onComplete).toHaveBeenCalledOnce();
  });
});
