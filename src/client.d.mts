export declare const SITE: string
export declare const VERSION: string
export declare const MAX_JOB_CHARS: number
export declare const LINKS: {signup: string; keys: string; pricing: string; docs: string}

export interface HumanizeResult {
  /** Rewritten text. */
  content: string
  /** Characters billed (UTF-16 units of the input). */
  chars: number
  /** Segments the text was processed in. */
  segments: number
  /** Segments that failed number/length checks and were kept as the original. */
  preserved: number
}

export interface Progress {part: number; parts: number; percent: number; status: 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'}

export interface Quota {limit: number; used: number; reserved: number; remaining: number; packRemaining: number; username?: string; email?: string | null; [k: string]: unknown}

export declare class ZiranxieError extends Error {
  status: number
  code: string
  /** What to do next, often with a link to the site. */
  hint: string
}

export declare function splitText(text: string, max?: number): string[]

export declare class Ziranxie {
  constructor(options?: {apiKey?: string; baseUrl?: string; pollMs?: number; userAgent?: string})
  /** Rewrites text of any length; longer than 20,000 characters is split at paragraph breaks. */
  humanize(text: string, options?: {level?: 1 | 2 | 3 | 4 | 5; signal?: AbortSignal; onProgress?: (p: Progress) => void}): Promise<HumanizeResult>
  humanizeOne(text: string, options?: {level?: number; signal?: AbortSignal; onProgress?: (job: unknown) => void}): Promise<HumanizeResult>
  me(options?: {signal?: AbortSignal}): Promise<Quota>
}
