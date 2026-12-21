// Define all x-permit extensions as object properties
export const PERMIT_EXTENSIONS = {
  RESOURCE: 'x-permit-resource',
  ACTION: 'x-permit-action',
  ROLE: 'x-permit-role',
  RESOURCE_ROLE: 'x-permit-resource-role',
  RELATION: 'x-permit-relation',
  DERIVED_ROLE: 'x-permit-derived-role',
} as const;

export interface ProcessorProps {
  inputPath: string;
  setProgress: (message: string) => void;
  setStatus: (status: 'loading' | 'error' | 'success') => void;
  setError: (error: string | null) => void;
  setProcessingDone: (done: boolean) => void;
}
