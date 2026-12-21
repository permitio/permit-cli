import { writeInput } from '#tests/utils/writeInput.js';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'ink-testing-library';
import OpenapiForm from '#src/components/env/openapi/OpenapiForm.js';

describe('OpenapiForm', () => {
  afterEach(cleanup);

  it('should render the input form with correct label', () => {
    const { lastFrame } = render(
      <OpenapiForm inputPath="" setInputPath={() => {}} onSubmit={() => {}} />,
    );

    expect(lastFrame()).toContain('Enter the path to your OpenAPI spec file');
  });

  it('should show the current input path', () => {
    const { lastFrame } = render(
      <OpenapiForm inputPath="/path/to/file.json" setInputPath={() => {}} onSubmit={() => {}} />,
    );

    expect(lastFrame()).toContain('/path/to/file.json');
  });

  it('should use TextInput to handle typing', async () => {
    const setInputPathMock = vi.fn();
    const { stdin } = render(
      <OpenapiForm inputPath="" setInputPath={setInputPathMock} onSubmit={() => {}} />,
    );
    await writeInput(stdin, 'spec.json');
    await vi.waitFor(() => expect(setInputPathMock).toHaveBeenCalledWith('spec.json'));
  });

  it('should call onSubmit when pressing enter', async () => {
    const onSubmitMock = vi.fn();
    const { stdin } = render(
      <OpenapiForm
        inputPath="/path/to/file.json"
        setInputPath={() => {}}
        onSubmit={onSubmitMock}
      />,
    );

    await writeInput(stdin, '\r');

    await vi.waitFor(() => expect(onSubmitMock).toHaveBeenCalledTimes(1));
  });

  it('should show placeholder text when input is empty', () => {
    const { lastFrame } = render(
      <OpenapiForm inputPath="" setInputPath={() => {}} onSubmit={() => {}} />,
    );

    expect(lastFrame()).toContain('Path to local file or URL');
  });
});
