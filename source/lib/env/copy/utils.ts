export function cleanKey(key: string): string {
  // Replace spaces with underscores and remove special characters
  return key.replaceAll(/\s+/gu, '_').replaceAll(/[^a-zA-Z0-9_]/gu, '');
}
