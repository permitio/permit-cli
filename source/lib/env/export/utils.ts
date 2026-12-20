import type { WarningCollector } from '#src/lib/env/export/types.js';
import { getPermitApiUrl } from '#src/config.js';

export function createSafeId(...parts: string[]): string {
  return parts
    .map(part => (part || '').replaceAll(/[^a-zA-Z0-9_]/gu, '_'))
    .filter(Boolean)
    .join('_');
}

export function createWarningCollector(): WarningCollector {
  const warnings: string[] = [];

  return {
    addWarning(warning: string) {
      warnings.push(warning);
    },
    getWarnings() {
      return warnings;
    },
  };
}

export const generateProviderBlock = () => `
terraform {
  required_providers {
    permitio = {
      source = "permitio/permit-io"
      version = "~> 0.0.12"
    }
  }
}

variable "PERMIT_API_KEY" {
  type        = string
  description = "The API key for the Permit.io API"
}

provider "permitio" {
  api_url = "${getPermitApiUrl()}"
  api_key = var.PERMIT_API_KEY
}
`;
