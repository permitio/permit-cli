import React, { useCallback, useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import Spinner from 'ink-spinner';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { loadAuthToken } from '#src/lib/auth.js';
import { getApiPdpsConfigUrl, getPermitApiUrl } from '#src/config.js';
import { useAuth } from '#src/components/AuthProvider.js';
import SelectInput from 'ink-select-input';

const runDocker = promisify(execFile);

interface Props {
  opa?: number | undefined;
  dryRun?: boolean;
  onComplete?: () => void;
  onError?: (error: string) => void;
  skipWaitScreen?: boolean; // New prop to control wait behavior
  tag?: string;
}

export default function PDPRunComponent({
  opa,
  dryRun = false,
  onComplete,
  onError,
  skipWaitScreen = true, // Default to showing wait screen
  tag = 'latest',
}: Props) {
  const { authToken } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dockerCommand, setDockerCommand] = useState<string>('');
  const [containerInfo, setContainerInfo] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [dockerAvailable, setDockerAvailable] = useState(true);
  const [waitDisplay, setWaitDisplay] = useState<boolean>(Boolean(onComplete) && !skipWaitScreen);
  const [operationCompleted, setOperationCompleted] = useState(false);

  // Helper function to handle exit if no callbacks provided
  const exitIfNoCallbacks = useCallback(() => {
    if (!onComplete && !onError) {
      // Add a small delay to ensure React renders the final state
      setTimeout(() => {
        process.exit(0);
      }, 100);
    }
  }, [onComplete, onError]);

  useEffect(() => {
    const generateDockerCommand = async () => {
      try {
        setLoading(true);

        // Use the token from AuthProvider, or load from storage if needed
        const token = authToken || (await loadAuthToken());

        if (!token) {
          throw new Error(
            'No authentication token available. Please login first with `permit login`',
          );
        }

        // Fetch PDP configuration
        const response = await fetch(getApiPdpsConfigUrl(), {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          throw new Error(`Failed to fetch PDP configuration: ${response.statusText}`);
        }

        const config = await response.json();

        const args = [
          'run',
          '-d',
          '-p',
          '7766:7000',
          ...(opa ? ['-p', `${opa}:8181`] : []),
          '-e',
          'PDP_API_KEY',
          '-e',
          'PDP_CONTROL_PLANE',
          `permitio/pdp-v2:${tag}`,
        ];
        const controlPlane = config.controlPlane || getPermitApiUrl();
        setDockerCommand(
          `Set PDP_API_KEY and PDP_CONTROL_PLANE (${controlPlane}) in your environment, then run:\ndocker ${args.join(' ')}`,
        );

        if (dryRun) {
          // For dry run, mark as completed
          setOperationCompleted(true);

          // Call onComplete immediately if skipWaitScreen is true
          if (onComplete && skipWaitScreen) {
            onComplete();
          } else if (!onComplete && !onError) {
            // If no callbacks, we'll exit after rendering
            exitIfNoCallbacks();
          }
        } else {
          // Check if Docker is installed
          try {
            await runDocker('docker', ['--version']);
            setDockerAvailable(true);
          } catch {
            // Not using the error value, using underscore to indicate intentionally unused
            setDockerAvailable(false);
            throw new Error(
              'Docker is not installed or not in PATH. Please install Docker to run the PDP container.',
            );
          }

          // Run the Docker command
          if (dockerAvailable) {
            try {
              // Execute docker command with -d flag to run in detached mode
              const { stdout } = await runDocker('docker', args, {
                env: { ...process.env, PDP_API_KEY: token, PDP_CONTROL_PLANE: controlPlane },
              });

              // Get container ID (it's returned by the command when using -d)
              const containerId = stdout.trim();

              const { stdout: nameOutput } = await runDocker('docker', [
                'inspect',
                '--format={{.Name}}',
                containerId,
              ]);
              const containerName = nameOutput.trim().replace(/^\//u, ''); // Remove leading / from name

              setContainerInfo({ id: containerId, name: containerName });
              setOperationCompleted(true);

              // Call onComplete prop immediately if skipWaitScreen is true
              if (onComplete && skipWaitScreen) {
                onComplete();
              } else if (!onComplete && !onError) {
                // If no callbacks, we'll exit after rendering
                exitIfNoCallbacks();
              }
            } catch (error_) {
              const errorMessage = error_ instanceof Error ? error_.message : String(error_);
              throw new Error(`Failed to run Docker command: ${errorMessage}`, { cause: error_ });
            }
          }
        }
      } catch (error_) {
        const errorMessage = error_ instanceof Error ? error_.message : String(error_);
        setError(errorMessage);

        // Call onError prop when an error occurs
        if (onError) {
          onError(errorMessage);
        } else if (!onComplete) {
          // If no error callback and no completion callback, exit with error code
          setTimeout(() => {
            process.exit(1);
          }, 100);
        }
      } finally {
        setLoading(false);
      }
    };

    generateDockerCommand();
  }, [
    opa,
    dryRun,
    authToken,
    dockerAvailable,
    skipWaitScreen,
    onComplete,
    onError,
    exitIfNoCallbacks,
  ]);

  if (loading) {
    return (
      <Box>
        <Text>
          <Spinner type="dots" />{' '}
          {dryRun ? 'Generating Docker command...' : 'Starting PDP Docker container...'}
        </Text>
      </Box>
    );
  }

  if (error) {
    // If Docker isn't available, still show the command
    if (!dockerAvailable || error.includes('Docker is not installed')) {
      return (
        <Box flexDirection="column">
          <Text color="yellow">
            Docker is not available. Here&apos;s the command you can run manually:
          </Text>
          <Text>{dockerCommand}</Text>
          <Text color="red">Error: {error}</Text>
        </Box>
      );
    }

    return (
      <Box flexDirection="column">
        <Text color="red">Error: {error}</Text>
        <Text>You can try running the command manually:</Text>
        <Text>{dockerCommand}</Text>
      </Box>
    );
  }

  // For dry run without wait screen
  if (dryRun && (!waitDisplay || !onComplete)) {
    // If no callbacks, exit after rendering
    if (!onComplete && !onError) {
      exitIfNoCallbacks();
    }

    return (
      <Box flexDirection="column">
        <Text>Run the following command to start the PDP container:</Text>
        <Text>{dockerCommand}</Text>
      </Box>
    );
  }

  // For dry run with wait screen and continue button
  if (dryRun && waitDisplay && onComplete) {
    return (
      <Box flexDirection="column">
        <Text>Run the following command to start the PDP container:</Text>
        <Text>{dockerCommand}</Text>
        <SelectInput
          items={[{ label: 'Continue', value: 'continue' }]}
          onSelect={() => {
            if (onComplete) {
              onComplete();
            }
            setWaitDisplay(false);
          }}
        />
      </Box>
    );
  }

  // For live run with wait screen and continue button
  if (waitDisplay && onComplete && operationCompleted) {
    return (
      <Box flexDirection="column">
        <Text color="green">PDP container started successfully!</Text>
        <Text>
          Container ID: <Text color="cyan">{containerInfo?.id}</Text>
        </Text>
        <Text>
          Container Name: <Text color="cyan">{containerInfo?.name}</Text>
        </Text>
        <Text>
          The PDP is running on port 7766
          {opa ? ` with OPA exposed on port ${opa}` : ''}
        </Text>
        <Text>
          To stop the container, run: <Text color="yellow">docker kill {containerInfo?.id}</Text>
        </Text>
        <SelectInput
          items={[{ label: 'Continue', value: 'continue' }]}
          onSelect={() => {
            if (onComplete) {
              onComplete();
            }
            setWaitDisplay(false);
          }}
        />
      </Box>
    );
  }

  // Default success display
  // If no callbacks, exit after rendering this
  if (!onComplete && !onError && operationCompleted) {
    exitIfNoCallbacks();
  }

  return (
    <Box flexDirection="column">
      <Text color="green">PDP container started successfully!</Text>
      <Text>
        Container ID: <Text color="cyan">{containerInfo?.id}</Text>
      </Text>
      <Text>
        Container Name: <Text color="cyan">{containerInfo?.name}</Text>
      </Text>
      <Text>
        The PDP is running on port 7766
        {opa ? ` with OPA exposed on port ${opa}` : ''}
      </Text>
      <Text>
        To stop the container, run: <Text color="yellow">docker kill {containerInfo?.id}</Text>
      </Text>
    </Box>
  );
}
