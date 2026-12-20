import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'ink-testing-library';
import ImplementComponent from '#src/components/init/ImplementComponent.js';

const arrowDown = '\u001B[B';
const enter = '\r';

// Mock useAuth hook
vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: vi.fn(() => ({
    authToken: 'mockedAuthToken',
  })),
}));

describe('ImplementComponent', () => {
  it('should render the component', () => {
    const { lastFrame } = render(
      <ImplementComponent
        action="mockAction"
        resource="mockResource"
        onComplete={() => {}}
        onError={() => {}}
      />,
    );
    expect(lastFrame()).toMatch(/Implementation Example/u);
  });

  it("should call node function when language is 'node'", async () => {
    const { lastFrame, stdin } = render(
      <ImplementComponent
        action="mockAction"
        resource="mockResource"
        onComplete={() => {}}
        onError={() => {}}
      />,
    );
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });
    stdin.write(arrowDown);
    stdin.write(enter);
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });
    expect(lastFrame()).toMatch(/example.js/u);
  });
  it("should call python function when language is 'python'", async () => {
    const { lastFrame, stdin } = render(
      <ImplementComponent
        action="mockAction"
        resource="mockResource"
        onComplete={() => {}}
        onError={() => {}}
      />,
    );
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });
    stdin.write(arrowDown);
    stdin.write(arrowDown);
    stdin.write(enter);
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });
    expect(lastFrame()).toMatch(/example.py/u);
  });
  it("should call java function when language is 'java'", async () => {
    const { lastFrame, stdin } = render(
      <ImplementComponent
        action="mockAction"
        resource="mockResource"
        onComplete={() => {}}
        onError={() => {}}
      />,
    );
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });

    stdin.write(arrowDown);

    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });
    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });
    stdin.write(enter);
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });
    expect(lastFrame()).toMatch(/Example.java/u);
  });
  it("should call go function when language is 'go'", async () => {
    const { lastFrame, stdin } = render(
      <ImplementComponent
        action="mockAction"
        resource="mockResource"
        onComplete={() => {}}
        onError={() => {}}
      />,
    );
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });
    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });

    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });

    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });

    stdin.write(enter);
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });
    expect(lastFrame()).toMatch(/example.go/u);
  });

  it("should call ruby function when language is 'ruby'", async () => {
    const { lastFrame, stdin } = render(
      <ImplementComponent
        action="mockAction"
        resource="mockResource"
        onComplete={() => {}}
        onError={() => {}}
      />,
    );
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });
    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });

    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });

    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });
    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });

    stdin.write(enter);
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });
    expect(lastFrame()).toMatch(/example.rb/u);
  });

  it("should call dotnet function when language is 'dotnet'", async () => {
    const { lastFrame, stdin } = render(
      <ImplementComponent
        action="mockAction"
        resource="mockResource"
        onComplete={() => {}}
        onError={() => {}}
      />,
    );
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });
    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });

    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });

    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });
    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });
    stdin.write(arrowDown);
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });

    stdin.write(enter);
    await new Promise(resolve => {
      setTimeout(resolve, 100);
    });
    expect(lastFrame()).toMatch(/Example.cs/u);
  });
});
