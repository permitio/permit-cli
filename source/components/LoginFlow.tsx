import React, { useEffect } from 'react';
import { Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { browserAuth } from '#src/lib/auth.js';
import { useAuthApi } from '#src/hooks/useAuthApi.js';
import { useApiKeyApi } from '#src/hooks/useApiKeyApi.js';

interface LoginFlowProps {
  apiKey?: string | undefined;
  onSuccess: (accessToken: string, cookie: string) => void;
  onError: (error: string) => void;
}

const LoginFlow: React.FC<LoginFlowProps> = ({ apiKey, onSuccess, onError }) => {
  const { getLogin } = useAuthApi();
  const { validateApiKey } = useApiKeyApi();

  useEffect(() => {
    if (apiKey !== undefined) {
      if (validateApiKey(apiKey)) {
        onSuccess(apiKey, '');
      } else {
        onError('Invalid API key. Provide a valid key or omit --api-key to use the browser.');
      }
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;
    async function signIn() {
      try {
        const token = await browserAuth(signal);
        if (signal.aborted) return;
        const session = AbortSignal.any([signal, AbortSignal.timeout(30_000)]);
        const { headers, error } = await getLogin(token, session);
        if (signal.aborted) return;
        const [cookie] = headers.getSetCookie();
        if (error || !cookie) {
          onError('Could not start a Permit session. Check your connection and retry login.');
          return;
        }
        onSuccess(token, cookie);
      } catch (error) {
        if (!signal.aborted) {
          onError(error instanceof Error ? error.message : 'Browser login failed. Please retry.');
        }
      }
    }

    void signIn();
    return () => controller.abort();
  }, [apiKey, getLogin, onError, onSuccess, validateApiKey]);

  return (
    <Text>
      <Spinner type="dots" /> Logging in...
    </Text>
  );
};

export default LoginFlow;
