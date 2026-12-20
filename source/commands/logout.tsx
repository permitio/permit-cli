import React, { useEffect, useState } from 'react';
import Spinner from '#src/components/Spinner.js';
import { Text } from 'ink';
import { cleanAuthToken } from '#src/lib/auth.js';

export default function Logout() {
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    const clearSession = async () => {
      await cleanAuthToken();
      setLoading(false);
      process.exit(0);
    };

    clearSession();
  }, []);
  return loading ? (
    <Text>
      <Spinner type="dots" />
      Cleaning session...
    </Text>
  ) : (
    <Text>Logged Out</Text>
  );
}
