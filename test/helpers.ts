import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface Capture {
  request: { method: string; path: string; body: unknown };
  status: number;
  body: any;
}

export const fixture = (name: string): Capture =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`./contract/${name}.json`, import.meta.url)), 'utf8'));

export interface Call {
  url: URL;
  method: string;
  headers: Headers;
  body: any;
}

export function fakeFetch(responses: { status: number; body: unknown; headers?: Record<string, string>; setCookie?: string[] }[]) {
  const calls: Call[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: new URL(String(input)),
      method: init?.method ?? 'GET',
      headers: new Headers(init?.headers),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const next = responses[Math.min(calls.length - 1, responses.length - 1)];
    const headers = new Headers(next.headers);
    for (const cookie of next.setCookie ?? []) headers.append('Set-Cookie', cookie);
    return new Response(next.status === 204 ? null : JSON.stringify(next.body), { status: next.status, headers });
  }) as typeof fetch;
  return { impl, calls };
}

export const BASE = 'https://api.exemplo.test';
