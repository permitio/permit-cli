import { useCallback, useState } from 'react';
import { exec as execCallback } from 'child_process';
import { promisify } from 'util';

const execPromise = promisify(execCallback);

interface ExecOptions {
  timeout?: number;
}

export default function useExecCommand() {
  const [error, setError] = useState<string | null>(null);

  const exec = useCallback(async (command: string, options: ExecOptions = {}) => {
    const { timeout } = options;

    try {
      setError(null);
      const { stdout, stderr } = await execPromise(command, { timeout });
      // Return both stdout and stderr
      return { stdout, stderr };
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : String(error_));
      throw error_;
    }
  }, []);

  return { error, exec };
}
