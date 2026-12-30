export interface RunRequest {
  /** Faqat o'quvchi kodi: yozilish xatosi tekshiruv kodi bilan aralashmasin. */
  source: string;
  /** O'quvchi kodi va tekshiruv kodi birga. */
  full: string;
}

export interface RunResult {
  output: string;
  /** Bo'sh bo'lsa xato yo'q */
  error: string;
  /** Xato qatori, noma'lum bo'lsa 0 */
  line: number;
}

export type WorkerMessage = { type: 'ready' } | { type: 'failed'; reason: string } | { type: 'result'; result: RunResult };
