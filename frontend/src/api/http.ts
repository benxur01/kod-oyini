/** Serverga so'rov. Xatolar ikki xil: server rad etdi (ApiError) yoki javob kelmadi (NetworkError). */

export class ApiError extends Error {
  override name = 'ApiError';

  constructor(readonly status: number, readonly code: string, readonly detail: string,
    readonly fields: Record<string, string> = {}, readonly retryAfter = 0) {
    super(`${status} ${code}`);
  }
}

export class NetworkError extends Error {
  override name = 'NetworkError';
}

/** Keyinroq qayta urinsa o'tishi mumkin bo'lgan xato. */
export function isTransient(error: unknown): boolean {
  return error instanceof NetworkError || (error instanceof ApiError && (error.status >= 500 || error.status === 429));
}

export function hasCode(error: unknown, ...codes: string[]): boolean {
  return error instanceof ApiError && codes.includes(error.code);
}

const OFFLINE = 'Internet uzildi. Ulanishni tekshirib, qayta urining.';

/** Foydalanuvchiga ko'rsatiladigan matn. */
export function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.detail : OFFLINE;
}

export interface RequestOptions {
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeout?: number;
  /** Sahifa yopilsa ham so'rov oxiriga yetadi. */
  keepalive?: boolean;
  /** Javob JSON emas, shu turdagi fayl: `Download` qaytadi. */
  file?: string;
}

export interface Download {
  name: string;
  content: Blob;
}

export type Request = <T>(method: string, path: string, options?: RequestOptions) => Promise<T>;

interface Problem {
  code?: string;
  detail?: string;
  errors?: { field: string; message: string }[];
}

export const request: Request = async <T>(method: string, path: string, options: RequestOptions = {}) => {
  const { body, headers, signal, timeout = 10_000, keepalive = false, file } = options;
  const limit = AbortSignal.timeout(timeout);
  let response: Response;
  let content: Blob;
  try {
    response = await fetch(path, {
      method,
      keepalive,
      headers: { Accept: file ?? 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    });
    content = await response.blob();
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new NetworkError(path, { cause: error });
  }
  if (response.ok && file) return { name: fileName(response), content } as T;
  const text = await content.text();
  if (response.ok) return (text ? JSON.parse(text) : undefined) as T;

  let problem: Problem = {};
  try {
    problem = JSON.parse(text) as Problem;
  } catch { /* oradagi proksi HTML qaytargan bo'lishi mumkin */ }
  throw new ApiError(response.status, problem.code ?? 'INTERNAL',
    problem.detail ?? 'Server javob bermadi. Biroz kutib, qayta urining.',
    Object.fromEntries((problem.errors ?? []).map(e => [e.field, e.message])),
    Number(response.headers.get('Retry-After')) || 0);
};

const fileName = (response: Response) =>
  /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'fayl';
