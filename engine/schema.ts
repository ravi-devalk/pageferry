type Dict = Record<string, unknown>;
export const documentLimit = 200_000;
export class InputError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function dictionary(value: unknown): Dict {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new InputError('Expected an object.');
  }
  return value as Dict;
}

export function parseJson(source: string): unknown {
  if (new TextEncoder().encode(source).length > documentLimit) throw new InputError('Use a JSON file smaller than 200 KB.');
  try { return JSON.parse(source); }
  catch { throw new InputError('This file does not contain valid JSON.'); }
}

