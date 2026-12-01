import { isIP } from 'node:net';

const BRACKETED = /^\[([^\]]+)\](?::\d{1,5})?$/;
const IPV4_WITH_PORT = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/;

function withoutPort(item: string): string {
  return item.match(BRACKETED)?.[1] ?? item.match(IPV4_WITH_PORT)?.[1] ?? item;
}

/** IP do comprador na cadeia `X-Forwarded-For`, `hops` proxies confiáveis antes do fim; cadeia curta demais ou item que não é IP dá `null`. */
export function trustedClientIp(forwardedFor: string | null, hops: number): string | null {
  if (!forwardedFor) return null;
  const chain = forwardedFor.split(',').map((item) => item.trim());
  const position = chain.length - 1 - hops;
  if (position < 0) return null;
  const candidate = withoutPort(chain[position]);
  return isIP(candidate) ? candidate : null;
}
