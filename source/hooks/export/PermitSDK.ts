import { Permit } from 'permitio';
import React from 'react';
import { getPermitApiUrl } from '#src/config.js';

export const usePermitSDK = (token: string, pdpUrl = 'http://localhost:7766') =>
  React.useMemo(
    () =>
      new Permit({
        token,
        pdp: pdpUrl,
        apiUrl: getPermitApiUrl(),
      }),
    [token, pdpUrl],
  );
