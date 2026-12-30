import { request } from '../api/http';
import type { JoinResponse, StateResponse, SubmissionInput } from '../api/types';

/** @param code QR havolasidagi kod, PIN qo'lda yozilgan bo'lsa bo'sh */
export const join = (pin: string, code: string, nickname: string) =>
  request<JoinResponse>('POST', '/api/games/join', { body: { pin, nickname, ...(code && { code }) } });

/** Shu PIN bilan kirish mumkinmi. Xatolari `join` niki bilan bir xil. */
export const checkPin = (pin: string, code: string) =>
  request<void>('GET', `/api/games/pin/${pin}${code && `?${new URLSearchParams({ code })}`}`);

export const playerHeaders = (token: string) => ({ 'X-Player-Token': token });

export const studentApi = (gameId: string, token: string) => {
  const headers = playerHeaders(token);
  return {
    state: () => request<StateResponse>('GET', `/api/games/${gameId}/state`, { headers }),
    ready: () => request<void>('POST', `/api/games/${gameId}/ready`, { headers }),
    // Qisqa kutish: javob vaqti cheklangan, osilib qolgan ulanishdan ko'ra qayta yuborgan yaxshi.
    submit: (body: SubmissionInput) =>
      request<void>('POST', `/api/games/${gameId}/submissions`, { headers, body, timeout: 4_000 }),
  };
};
