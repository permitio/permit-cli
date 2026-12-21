import { z } from 'zod';
import { getCloudPdpUrl, getPermitApiUrl } from '#src/config.js';

const key = z.string().refine(value => value.trim().length > 0);
const attributes = z.record(z.string(), z.unknown());
const user = z.object({
  key: key.nullish(),
  id: key.nullish(),
  email: z.string().nullish(),
  firstName: z.string().nullish(),
  lastName: z.string().nullish(),
  attributes: attributes.nullish(),
});
const request = z.object({
  user: z.union([key, user]),
  action: key,
  tenant: key.nullish(),
  resource: z.object({
    type: key,
    key: z.string().nullish(),
    id: z.string().nullish(),
    tenant: key.nullish(),
    attributes: attributes.nullish(),
    context: attributes.nullish(),
  }),
  context: attributes.nullish(),
});
const record = z.object({
  id: key,
  query: z.enum(['permit/root', 'permit/check', 'permit/bulk', 'permit/bulk_check']).nullish(),
  user_key: key.nullish(),
  resource_type: key.nullish(),
  resource: z.string().nullish(),
  tenant: key.nullish(),
  action: key.nullish(),
  decision: z.boolean().nullish(),
  input: z.unknown().optional(),
  raw_data: z.object({ input: z.unknown().optional() }).nullish(),
  context: attributes.nullish(),
});

function local(url: URL) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
}

/** Reject credential-bearing URLs and unencrypted connections outside local development. */
export function isAuditEndpoint(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return (
    (url.protocol === 'https:' || (url.protocol === 'http:' && local(url))) &&
    !url.password &&
    !url.username &&
    !value.includes('?') &&
    !value.includes('#')
  );
}

/** Decide whether an implicit source credential can be used for this destination. */
export function acceptsSourceKey(pdpUrl: string): boolean {
  const url = new URL(pdpUrl);
  return local(url) || url.origin === getCloudPdpUrl();
}

export function isDefaultSource(apiUrl?: string): boolean {
  return !apiUrl || new URL(apiUrl).href === `${getPermitApiUrl()}/`;
}

/**
 * Reconstruct one /allowed request from the recorded check, never from a granting role.
 * The API exposes OPA input directly, under raw_data, or in older context envelopes.
 * Only remove a type prefix from a flat reference. Keep explicit instance keys intact.
 */
export function readAuditDecision(summary: unknown, detail: unknown) {
  const row = record.safeParse(summary);
  const entry = record.safeParse(detail);
  if (!row.success || !entry.success || row.data.id !== entry.data.id) return null;
  const log = entry.data;
  const original = log.decision ?? row.data.decision;
  if (original === undefined || original === null) return null;
  if (typeof row.data.decision === 'boolean' && row.data.decision !== original) return null;

  const input = log.input ?? log.raw_data?.input ?? row.data.input ?? row.data.raw_data?.input;
  const context = log.context ?? row.data.context;
  const legacy =
    !input && context && 'user' in context && 'resource' in context && 'action' in context;
  const flat = log.resource ?? row.data.resource ?? '';
  const separator = flat.indexOf(':');
  const type =
    log.resource_type ??
    row.data.resource_type ??
    (separator > 0 ? flat.slice(0, separator) : undefined);
  const flatKey = type && flat.startsWith(`${type}:`) ? flat.slice(type.length + 1) : flat;
  const parsed = request.safeParse(
    input ??
      (legacy
        ? context
        : {
            user: log.user_key ?? row.data.user_key,
            action: log.action ?? row.data.action,
            resource: { type, key: flatKey },
          }),
  );
  if (!parsed.success) return null;

  const check = parsed.data;
  const actor = typeof check.user === 'string' ? { key: check.user } : check.user;
  const actorKey = actor.key ?? log.user_key ?? row.data.user_key ?? actor.id;
  if (!actorKey) return null;
  const { resource } = check;
  const tenant = resource.tenant ?? check.tenant ?? log.tenant ?? row.data.tenant ?? 'default';
  const instance = resource.key ?? resource.id ?? flatKey;
  return {
    original,
    body: {
      user: {
        key: actorKey,
        ...(actor.email && { email: actor.email }),
        ...(actor.firstName && { firstName: actor.firstName }),
        ...(actor.lastName && { lastName: actor.lastName }),
        attributes: actor.attributes ?? {},
      },
      action: check.action,
      resource: {
        type: resource.type,
        tenant,
        ...(instance && { key: instance }),
        attributes: resource.attributes ?? {},
        context: resource.context ?? {},
      },
      context: check.context ?? (legacy ? {} : (context ?? {})),
    },
  };
}

/** Read an explicit Boolean decision without treating missing or malformed data as a denial. */
export function readPdpDecision(value: unknown): boolean | undefined {
  const parsed = z
    .object({
      allow: z.boolean().optional(),
      allowed: z.boolean().optional(),
      result: z.boolean().optional(),
    })
    .safeParse(value);
  if (!parsed.success) return undefined;
  // The Rust PDP defaults its deprecated result field to false even when allow is true.
  const { allow, allowed, result } = parsed.data;
  if (allow === true && result === false && allowed !== false) return true;
  const decisions = new Set(Object.values(parsed.data));
  if (decisions.size !== 1) return undefined;
  return allow ?? allowed ?? result;
}
