import type { Response } from 'express';
import type { Tokens } from '@app/contracts';

const DAY_MS = 86_400_000;

export function setAuthCookies(res: Response, tokens: Tokens, secure: boolean, sameSite: 'strict' | 'lax') {
  const options = { httpOnly: true, secure, sameSite, path: '/' };
  res.cookie('accessToken', tokens.accessToken, { ...options, maxAge: 15 * 60_000 });
  res.cookie('refreshToken', tokens.refreshToken, { ...options, maxAge: 7 * DAY_MS });
}

export function clearAuthCookies(res: Response) {
  res.clearCookie('accessToken', { path: '/' });
  res.clearCookie('refreshToken', { path: '/' });
}

export function setPreferenceCookies(res: Response, language: string, appearance: string, secure: boolean) {
  const options = { secure, path: '/', maxAge: 365 * DAY_MS };
  res.cookie('preferredLanguage', language, { ...options, sameSite: 'strict' });
  res.cookie('NEXT_LOCALE', language, { ...options, sameSite: 'lax', maxAge: 3650 * DAY_MS });
  res.cookie('appearance', appearance, { ...options, sameSite: 'lax' });
}
