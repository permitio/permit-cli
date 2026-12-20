import type { ExportClient } from '#src/lib/env/export/client.js';
import type { HCLGenerator, WarningCollector } from '#src/lib/env/export/types.js';
import { createSafeId, hclTemplate } from '#src/lib/env/export/utils.js';

const BUILTIN_USER_ATTRIBUTES = ['key', 'roles', 'email', 'first_name', 'last_name'];

interface UserAttributeData {
  label: string;
  key: string;
  type: string;
  description: string;
}

export class UserAttributesGenerator implements HCLGenerator {
  name = 'user attribute';
  readonly exportedKeys = new Set<string>();
  private readonly template = hclTemplate<{ attributes: UserAttributeData[] }>(
    'user-attribute.hcl',
  );

  constructor(
    private permit: ExportClient,
    private warningCollector: WarningCollector,
  ) {}

  private normalizeType(type: string): string {
    if (type === 'boolean') return 'bool';
    if (
      ['string', 'bool', 'number', 'time', 'array', 'json', 'object', 'object_array'].includes(type)
    ) {
      return type;
    }
    this.warningCollector.addWarning(`Unknown attribute type: ${type}, using 'string' as default`);
    return 'string';
  }

  async generateHCL(): Promise<string> {
    this.exportedKeys.clear();
    try {
      const user = await this.permit.api.resources.get('__user');
      const attributes = Object.entries(user.attributes ?? {})
        .filter(
          ([key, attr]) =>
            !BUILTIN_USER_ATTRIBUTES.includes(key) &&
            !/built[ -]in attribute/iu.test(attr.description ?? ''),
        )
        .map(([key, attr]) => ({
          label: createSafeId(`user_${key}`),
          key,
          type: this.normalizeType(attr.type),
          description: attr.description ?? '',
        }));
      if (attributes.length === 0) return '';
      const rendered = this.template({ attributes });
      for (const { key } of attributes) this.exportedKeys.add(key);
      return `\n# User Attributes\n${rendered}`;
    } catch (error) {
      this.warningCollector.addWarning(`Failed to export user attributes: ${error}`);
      return '';
    }
  }
}
