import { describe, expect, it } from 'vitest';
import { readAuditDecision, readPdpDecision } from '#src/lib/auditReplay.js';

const log = {
  id: 'log',
  user_key: 'alice',
  action: 'read',
  resource_type: 'book',
  decision: false,
};

describe('audit input', () => {
  it('keeps the original instance even when a related grant contributed to the decision', () => {
    const detail = {
      ...log,
      input: {
        user: { key: 'alice', email: 'alice@example.invalid', attributes: { active: false } },
        action: 'read',
        resource: { type: 'book', key: 'book:chapter:23', tenant: 'library' },
      },
      debug: { rebac: { allowing_roles: [{ resource: 'folder:other' }] } },
      context: { account: { limit: 0 } },
    };
    expect(readAuditDecision(log, detail)).toEqual({
      original: false,
      body: {
        user: detail.input.user,
        resource: { ...detail.input.resource, attributes: {}, context: {} },
        context: detail.context,
        action: 'read',
      },
    });
  });

  it('accepts an older context envelope and resource id', () => {
    const detail = {
      ...log,
      context: {
        tenant: 'library',
        action: 'read',
        user: { id: 'alice' },
        resource: { id: 'edition', type: 'book' },
        context: { revision: 'old' },
      },
    };
    expect(readAuditDecision(log, detail)?.body).toMatchObject({
      user: { key: 'alice' },
      resource: { type: 'book', tenant: 'library', key: 'edition' },
      context: { revision: 'old' },
    });
  });

  it('preserves a raw string user and v1 resource id', () => {
    const raw = { user: 'alice', action: 'read', resource: { type: 'book', id: 'x:y' } };
    expect(
      readAuditDecision(log, { ...log, input: null, raw_data: { input: raw } })?.body,
    ).toMatchObject({ user: { key: 'alice' }, resource: { key: 'x:y', tenant: 'default' } });
  });

  it('splits only a matching type prefix in a flat resource reference', () => {
    for (const value of ['book:a:b', 'a:b']) {
      const result = readAuditDecision(log, { ...log, resource: value });
      expect(result?.body.resource).toMatchObject({ type: 'book', key: 'a:b' });
    }
  });

  it('does not invent an instance key for a type-level check', () => {
    const result = readAuditDecision(log, { ...log, tenant: null });
    expect(result?.body.resource).toEqual({
      type: 'book',
      tenant: 'default',
      attributes: {},
      context: {},
    });
  });

  it('uses a summary decision when detail omits it', () => {
    expect(readAuditDecision(log, { id: log.id })?.original).toBe(false);
  });

  it.each([
    { id: 'other' },
    { decision: 'false' },
    { decision: true },
    { query: 'permit/any_tenant' },
    { input: [] },
    { input: { checks: [] } },
    { context: 'malformed' },
    { input: { user: 'a', action: 'view', resource: { type: 'file', attributes: [] } } },
    { input: { user: 'a', action: 'view', resource: { type: 'file', key: 123 } } },
    { input: { user: { attributes: 'invalid' }, action: 'view', resource: { type: 'file' } } },
  ])('rejects inconsistent or unsupported data %o', fields => {
    expect(readAuditDecision(log, { ...log, ...fields })).toBeNull();
  });

  it.each(['decision', 'resource_type', 'user_key', 'action'])('requires %s', field => {
    const incomplete = { ...log, [field]: undefined };
    expect(readAuditDecision(incomplete, incomplete)).toBeNull();
  });
});

describe('target decisions', () => {
  it.each(['allow', 'allowed', 'result'])('requires a Boolean for %s', name => {
    expect(readPdpDecision({ [name]: false })).toBe(false);
    expect(readPdpDecision({ [name]: true })).toBe(true);
    expect(readPdpDecision({ [name]: 1 })).toBeUndefined();
  });

  it('reads an explicit allow when the deprecated PDP result defaults to false', () => {
    expect(readPdpDecision({ allow: false, result: false })).toBe(false);
    expect(readPdpDecision({ allow: true, result: false })).toBe(true);
  });

  it('rejects other conflicting aliases and malformed decisions', () => {
    expect(readPdpDecision({ allow: true, allowed: false })).toBeUndefined();
    expect(readPdpDecision({ allow: true, allowed: false, result: false })).toBeUndefined();
    expect(readPdpDecision({ allow: false, result: true })).toBeUndefined();
    expect(readPdpDecision({ allowed: true, result: false })).toBeUndefined();
    expect(readPdpDecision({ allow: 'true', result: false })).toBeUndefined();
  });
});
