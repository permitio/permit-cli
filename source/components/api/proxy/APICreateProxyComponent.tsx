import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text } from 'ink';
import TextInput from 'ink-text-input';
import Spinner from '#src/components/Spinner.js';
import SelectInput from 'ink-select-input';
import type { infer as zType } from 'zod';
import { useCreateProxy } from '#src/hooks/useCreateProxy.js';
import { useParseProxyData } from '#src/hooks/useParseProxyData.js';
import type { options as originalOptions } from '#src/commands/api/create/proxy.js';

import type { ProxyConfigOptions } from '#src/utils/api/proxy/createutils.js';

type ExtendedOptions = zType<typeof originalOptions>;

interface SelectItem<T> {
  label: string;
  value: T;
  key?: string;
}

type MappingRule = NonNullable<ProxyConfigOptions['mapping_rules']>[number];

type Field =
  | 'name'
  | 'key'
  | 'authMechanism'
  | 'secret'
  | 'mapping_start'
  | 'mapping_url'
  | 'mapping_url_type'
  | 'mapping_http_method'
  | 'mapping_resource'
  | 'mapping_headers'
  | 'mapping_headers_repeat'
  | 'mapping_action'
  | 'mapping_priority'
  | 'mapping_confirm'
  | 'mapping_repeat'
  | 'done';

const yesNoOptions = [
  { label: 'Yes', value: 'y', key: 'yes' },
  { label: 'No', value: 'n', key: 'no' },
] as SelectItem<'y' | 'n'>[];

const authMechanismOptions = [
  { label: 'Bearer', value: 'Bearer' },
  { label: 'Basic', value: 'Basic' },
  { label: 'Headers', value: 'Headers' },
];

export default function APICreateProxyComponent({ options }: { options: ExtendedOptions }) {
  const { payload, parseError } = useParseProxyData(options);
  const { status, errorMessage, createProxy, formatErrorMessage, setStatus, setErrorMessage } =
    useCreateProxy();

  // Initial values
  const {
    name: initialName = '',
    key: initialKey = '',
    authMechanism: initialAuthMechanism = '',
    secret: initialSecret = '',
  } = options;

  const {
    mappingRuleMethod: initialMappingMethod,
    mappingRuleUrl: initialMappingUrl,
    mappingRuleResource: initialMappingResource,
  } = options;

  // Basic fields
  const [proxyName, setProxyName] = useState(initialName);
  const [proxyKey, setProxyKey] = useState(initialKey);
  const [authMechanism, setAuthMechanism] = useState(initialAuthMechanism);
  const [proxySecret, setProxySecret] = useState(initialSecret);

  // Mapping rules state
  const [mappingRules, setMappingRules] = useState<MappingRule[]>(payload.mapping_rules || []);
  const initialSingleRule: Partial<MappingRule> = {};
  if (initialMappingUrl) initialSingleRule.url = initialMappingUrl;
  if (initialMappingMethod) {
    initialSingleRule.http_method = initialMappingMethod as MappingRule['http_method'];
  }
  if (initialMappingResource) {
    initialSingleRule.resource = initialMappingResource;
  }

  const hasMappingFlags = Boolean(
    initialMappingUrl || initialMappingMethod || initialMappingResource,
  );

  const [currentRule, setCurrentRule] = useState<Partial<MappingRule>>(initialSingleRule);
  const [headersInput, setHeadersInput] = useState('');

  const [mappingConfirmInput, setMappingConfirmInput] = useState('');

  // Sequence control
  const [currentField, setCurrentField] = useState<Field>('name');

  //  Prepare to create when we reach “done”
  const triggerCreate = useCallback(() => {
    createProxy({
      key: proxyKey,
      secret: proxySecret,
      name: proxyName,
      auth_mechanism: (authMechanism as 'Bearer' | 'Basic' | 'Headers') || 'Bearer',
      mapping_rules: mappingRules,
    }).catch(error => {
      setErrorMessage(error instanceof Error ? error.message : String(error));
      setStatus('error');
    });
  }, [
    createProxy,
    proxyKey,
    authMechanism,
    proxySecret,
    proxyName,
    mappingRules,
    setErrorMessage,
    setStatus,
  ]);

  //  Handle any parse errors
  useEffect(() => {
    if (parseError) {
      setErrorMessage(parseError);
      setStatus('error');
    }
  }, [parseError, setErrorMessage, setStatus]);

  // On first mount, pick the right first field
  const hasMountedRef = useRef(false);
  useEffect(() => {
    if (hasMountedRef.current) return;
    hasMountedRef.current = true;
    setStatus('input');

    // Ensure the sequence starts with name, key, authMechanism, and then secret
    if (!initialName) {
      setCurrentField('name');
    } else if (!initialKey) {
      setCurrentField('key');
    } else if (!authMechanism) {
      setCurrentField('authMechanism');
    } else if (!initialSecret) {
      setCurrentField('secret');
    } else if (hasMappingFlags) {
      // Jump to the first missing bit of that individual rule:
      if (!initialMappingUrl) setCurrentField('mapping_url');
      else if (!initialMappingMethod) setCurrentField('mapping_http_method');
      else if (initialMappingResource) {
        setCurrentField('mapping_headers');
      } else {
        setCurrentField('mapping_resource');
      }
    } else {
      setCurrentField('mapping_start');
    }
  }, [
    initialKey,
    initialSecret,
    initialName,
    authMechanism,
    hasMappingFlags,
    initialMappingUrl,
    initialMappingMethod,
    initialMappingResource,
    setStatus,
    setCurrentField,
  ]);

  //  When field becomes “done”, fire off creation
  useEffect(() => {
    if (currentField === 'done') {
      triggerCreate();
    }
  }, [currentField, triggerCreate]);

  // Input handler
  const handleSubmit = useCallback(
    (value: string) => {
      const val = value.trim();
      switch (currentField) {
        case 'name': {
          if (!val) return;
          setProxyName(val);
          setCurrentField('key');
          // Automatically set a default proxy key based on the name
          if (!proxyKey) {
            setProxyKey(val.toLowerCase().replaceAll(/\s+/gu, '-'));
          }
          break;
        }
        case 'key': {
          setCurrentField('authMechanism');
          break;
        }
        case 'authMechanism': {
          if (!val) return;
          setAuthMechanism(val as typeof authMechanism);
          setCurrentField('secret');
          break;
        }
        case 'secret': {
          if (!val) return;
          setProxySecret(val);
          setCurrentField('mapping_start');
          break;
        }
        case 'mapping_start': {
          if (val.toLowerCase() === 'n') {
            setCurrentField('done');
          } else {
            setCurrentField('mapping_url');
          }
          break;
        }
        case 'mapping_url': {
          if (!val) return;
          setCurrentRule(rule => ({ ...rule, url: val }));
          setCurrentField('mapping_url_type');
          break;
        }
        case 'mapping_url_type': {
          setCurrentField('mapping_http_method');
          break;
        }
        case 'mapping_http_method': {
          if (!val) return;
          setCurrentRule(rule => ({
            ...rule,
            http_method: val as MappingRule['http_method'],
          }));
          setCurrentField('mapping_resource');
          break;
        }
        case 'mapping_resource': {
          if (!val) return;
          setCurrentRule(rule => ({ ...rule, resource: val }));
          setCurrentField('mapping_headers');
          break;
        }
        case 'mapping_headers': {
          if (val) {
            try {
              const parsed: Record<string, string> = JSON.parse(val);
              if (typeof parsed === 'object' && !Array.isArray(parsed)) {
                setCurrentRule(rule => ({
                  ...rule,
                  headers: { ...rule.headers, ...parsed },
                }));
              }
            } catch {
              // Ignoring invalid JSON
              // Ignoring invalid JSON
            }
            setHeadersInput('');
            setCurrentField('mapping_headers_repeat');
          } else {
            setHeadersInput('');
            setCurrentField('mapping_action'); // Skip to the next field if no header is provided
          }
          break;
        }
        case 'mapping_headers_repeat': {
          setCurrentField(val === 'n' ? 'mapping_action' : 'mapping_headers');
          break;
        }
        case 'mapping_action': {
          if (val) {
            setCurrentRule(rule => ({ ...rule, action: val }));
          }
          setCurrentField('mapping_priority');
          break;
        }
        case 'mapping_priority': {
          if (val && !isNaN(Number(val))) {
            setCurrentRule(rule => ({
              ...rule,
              priority: Number(val),
            }));
          }
          setCurrentField('mapping_confirm');
          break;
        }
        case 'mapping_confirm': {
          // Make a one‑off copy
          const finishedRule = { ...(currentRule as MappingRule) };

          setMappingRules(rs => [...rs, finishedRule]);
          setCurrentRule({});
          setCurrentField('mapping_repeat');
          break;
        }

        case 'mapping_repeat': {
          if (val.toLowerCase() === 'n') {
            setCurrentField('done');
          } else {
            setCurrentField('mapping_url');
          }
          break;
        }
      }
    },
    [currentField, currentRule, proxyKey],
  );

  // Render phases
  if (status === 'input') {
    switch (currentField) {
      case 'name': {
        return (
          <>
            <Text color="yellow">Proxy Name is required. Please enter it:</Text>
            <TextInput
              value={proxyName}
              onChange={setProxyName}
              onSubmit={value => {
                handleSubmit(value);
                // Automatically set a default proxy key based on the name
                if (!proxyKey) {
                  setProxyKey(value.toLowerCase().replaceAll(/\s+/gu, '-'));
                }
              }}
            />
          </>
        );
      }
      case 'key': {
        return (
          <>
            <Text color="yellow">
              Proxy Key (optional, default: {proxyKey || 'name-based key'}):
            </Text>
            <TextInput value={proxyKey} onChange={setProxyKey} onSubmit={handleSubmit} />
          </>
        );
      }
      case 'authMechanism': {
        return (
          <>
            <Text color="yellow">Select Authentication Mechanism:</Text>
            <SelectInput
              items={authMechanismOptions}
              onSelect={({ value }) => handleSubmit(value)}
            />
          </>
        );
      }
      case 'secret': {
        return (
          <>
            <Text color="yellow">Proxy Secret is required. Please enter it:</Text>
            <TextInput value={proxySecret} onChange={setProxySecret} onSubmit={handleSubmit} />
          </>
        );
      }

      case 'mapping_start': {
        return (
          <>
            <Text color="yellow">Would you like to add mapping rules? (y/n):</Text>
            <SelectInput items={yesNoOptions} onSelect={({ value }) => handleSubmit(value)} />
          </>
        );
      }
      case 'mapping_url': {
        return (
          <>
            <Text color="yellow">
              Enter mapping rule URL-must start from http/https (full URL):
            </Text>
            <TextInput
              value={currentRule.url || ''}
              onChange={url => setCurrentRule(rule => ({ ...rule, url }))}
              onSubmit={handleSubmit}
            />
          </>
        );
      }
      case 'mapping_url_type': {
        return (
          <>
            <Text color="yellow">URL type? (default: none):</Text>
            <SelectInput
              items={[
                { label: 'None', value: '' },
                { label: 'Regex', value: 'regex' },
              ]}
              onSelect={({ value }) => {
                setCurrentRule(rule => {
                  // Clone the rule...
                  const copy = { ...rule };
                  if (value === 'regex') {
                    copy.url_type = value;
                  } else {
                    // Otherwise drop any existing url_type
                    delete copy.url_type;
                  }
                  return copy;
                });
                handleSubmit(value);
              }}
            />
          </>
        );
      }
      case 'mapping_http_method': {
        return (
          <>
            <Text color="yellow">HTTP method (get, post, put, delete, options, head, patch):</Text>
            <TextInput
              value={currentRule.http_method || ''}
              onChange={val =>
                setCurrentRule(rule => ({
                  ...rule,
                  http_method: val as MappingRule['http_method'],
                }))
              }
              onSubmit={handleSubmit}
            />
          </>
        );
      }
      case 'mapping_resource': {
        return (
          <>
            <Text color="yellow">Resource name (alphanumeric, hyphens allowed):</Text>
            <TextInput
              value={currentRule.resource || ''}
              onChange={val =>
                setCurrentRule(rule => ({
                  ...rule,
                  resource: val,
                }))
              }
              onSubmit={handleSubmit}
            />
          </>
        );
      }
      case 'mapping_headers': {
        return (
          <>
            <Text color="yellow">
              Enter a header as JSON (e.g., {'{"Authorization":"Bearer token"}'}) or press enter to
              skip:
            </Text>
            <TextInput value={headersInput} onChange={setHeadersInput} onSubmit={handleSubmit} />
          </>
        );
      }
      case 'mapping_headers_repeat': {
        return (
          <>
            <Text color="yellow">Add another header? (y/n):</Text>
            <SelectInput items={yesNoOptions} onSelect={({ value }) => handleSubmit(value)} />
          </>
        );
      }
      case 'mapping_action': {
        return (
          <>
            <Text color="yellow">Action (optional) ,default(&apos; &apos;):</Text>
            <TextInput
              value={currentRule.action || ''}
              onChange={val =>
                setCurrentRule(rule => ({
                  ...rule,
                  action: val,
                }))
              }
              onSubmit={handleSubmit}
            />
          </>
        );
      }
      case 'mapping_priority': {
        return (
          <>
            <Text color="yellow">Priority (number, optional) ,default(&apos; &apos;):</Text>
            <TextInput
              value={currentRule.priority?.toString() || ''}
              onChange={val => {
                // Only update if this is a valid integer string
                if (/^\d+$/u.test(val)) {
                  setCurrentRule(rule => ({ ...rule, priority: Number(val) }));
                } else if (val === '') {
                  setCurrentRule(rule => {
                    const newRule = { ...rule };
                    delete newRule.priority;
                    return newRule;
                  });
                }
                // Otherwise ignore the keystroke entirely
              }}
              onSubmit={handleSubmit}
            />
          </>
        );
      }
      case 'mapping_confirm': {
        return (
          <>
            <Text color="green">Mapping rule recorded:</Text>
            <Text color="cyan">
              URL: {currentRule.url || 'N/A'}, Method: {currentRule.http_method || 'N/A'}, Resource:{' '}
              {currentRule.resource || 'N/A'}
            </Text>
            {currentRule.headers && (
              <Text color="cyan">Headers: {JSON.stringify(currentRule.headers)}</Text>
            )}
            {currentRule.action && <Text color="cyan">Action: {currentRule.action}</Text>}
            {currentRule.priority !== undefined && (
              <Text color="cyan">Priority: {currentRule.priority}</Text>
            )}
            <Text color="yellow">Press enter to continue.</Text>
            <TextInput
              value={mappingConfirmInput}
              onChange={setMappingConfirmInput}
              onSubmit={input => {
                handleSubmit(input);
                setMappingConfirmInput('');
              }}
            />
          </>
        );
      }
      case 'mapping_repeat': {
        return (
          <>
            <Text color="yellow">Add another mapping rule?</Text>
            <SelectInput items={yesNoOptions} onSelect={({ value }) => handleSubmit(value)} />
          </>
        );
      }
    }
  }

  if (status === 'processing') {
    return (
      <Text>
        <Spinner type="dots" /> Creating proxy config...
      </Text>
    );
  }

  if (status === 'error' && errorMessage) {
    return <Text color="red">Error: {formatErrorMessage(errorMessage)}</Text>;
  }

  if (status === 'done') {
    return <Text color="green">Proxy Config created successfully!</Text>;
  }

  return null;
}
