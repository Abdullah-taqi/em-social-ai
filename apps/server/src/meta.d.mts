export class MetaError extends Error { code?: number; subcode?: number; http?: number; uncertain: boolean }
export function makeClient(cfg: any, opts?: { fetchImpl?: typeof fetch; sleep?: (ms: number) => Promise<void> }): any;
export function configFromEnv(env?: Record<string, string | undefined>): any;
