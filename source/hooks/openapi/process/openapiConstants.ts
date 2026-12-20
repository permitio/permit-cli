// Define all x-permit extensions as object properties
export const PERMIT_EXTENSIONS = {
  RESOURCE: 'x-permit-resource',
  ACTION: 'x-permit-action',
  ROLE: 'x-permit-role',
  RESOURCE_ROLE: 'x-permit-resource-role',
  RELATION: 'x-permit-relation',
  DERIVED_ROLE: 'x-permit-derived-role',
} as const;

// Define interface types
export interface ResourceKey {
  key: string;
}
export interface UrlMapping {
  url: string;
  http_method: string;
  resource: string;
  action: string;
}
export interface ProcessorContext {
  resources: Set<string>;
  actions: Map<string, Set<string>>;
  relations: Map<string, string>;
  mappings: UrlMapping[];
  errors: string[];
  warnings: string[];
  existingResources: ResourceKey[];
  baseUrl: string;
}
export interface ProcessorProps {
  inputPath: string;
  setProgress: (message: string) => void;
  setStatus: (status: 'loading' | 'error' | 'success') => void;
  setError: (error: string | null) => void;
  setProcessingDone: (done: boolean) => void;
}

// Define constants for repeated error messages
export const ERROR_CREATING_RESOURCE = 'Failed to create resource';
