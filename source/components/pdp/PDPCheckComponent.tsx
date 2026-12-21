import React, { useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { inspect } from 'node:util';
import { parseAttributes } from '#src/utils/attributes.js';
import type { PDPCheckProps } from '#src/commands/pdp/check.js';
import { useCheckPdpApi } from '#src/hooks/useCheckPdpApi.js';
import type { AuthorizationQuery } from '#src/hooks/useCheckPdpApi.js';

interface AllowedResult {
  allow: boolean | undefined;
}

export default function PDPCheckComponent({ options }: PDPCheckProps) {
  const [error, setError] = useState('');
  const [res, setRes] = useState<AllowedResult>({ allow: undefined });

  const { getAllowedCheck } = useCheckPdpApi();

  useEffect(() => {
    const queryPDP = async () => {
      try {
        const userAttrs = options.userAttributes ? parseAttributes(options.userAttributes) : {};
        const resourceAttrs = options.resourceAttributes
          ? parseAttributes(options.resourceAttributes)
          : {};

        const separator = options.resource.indexOf(':');
        const body = {
          user: {
            key: options.user,
            attributes: userAttrs,
          },
          resource: {
            type: separator === -1 ? options.resource : options.resource.slice(0, separator),
            key: separator === -1 ? '' : options.resource.slice(separator + 1),
            tenant: options.tenant,
            attributes: resourceAttrs,
          },
          action: options.action,
        };
        const {
          data,
          response,
          error: requestError,
        } = await getAllowedCheck(body as AuthorizationQuery, options.pdpurl);

        if (!response.ok) {
          throw new Error(requestError || `HTTP ${response.status}`);
        }
        if (typeof data?.allow !== 'boolean') {
          throw new TypeError('Missing or invalid PDP decision');
        }

        setRes({ allow: data.allow });
      } catch (error_) {
        process.exitCode = 1;
        setError(error_ instanceof Error ? error_.message : String(error_));
      }
    };

    queryPDP();
  }, [getAllowedCheck, options]);

  return (
    <>
      <Text>
        Checking user=&quot;{options.user}&quot;{' '}
        {options.userAttributes && `with attributes=${options.userAttributes} `}
        action=&quot;{options.action}&quot; resource=&quot;{options.resource}&quot;{' '}
        {options.resourceAttributes && `with attributes=${options.resourceAttributes} `}
        at tenant=&quot;{options.tenant}&quot;
      </Text>
      {res.allow === true && (
        <>
          <Text color={'green'}> ALLOWED </Text>
          <Box marginLeft={4}>
            <Text>
              {inspect(res, {
                colors: true,
                depth: null,
                maxArrayLength: Infinity,
              })}
            </Text>
          </Box>
        </>
      )}
      {res.allow === false && <Text color={'red'}> DENIED</Text>}
      {res.allow === undefined && error === '' && <Spinner type="dots" />}
      {error && <Text color="red">Request failed: {error}</Text>}
    </>
  );
}
