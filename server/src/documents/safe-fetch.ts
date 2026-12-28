import { BadRequestException } from '@nestjs/common';
import { lookup } from 'node:dns';
import { request as http } from 'node:http';
import { request as https } from 'node:https';
import { BlockList, isIP, LookupFunction } from 'node:net';

const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 4;

const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 3],
] as const) {
  blocked.addSubnet(net, bits, 'ipv4');
}
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
// tunnels and documentation ranges can point back inside
for (const [net, bits] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]] as const) {
  blocked.addSubnet(net, bits, 'ipv6');
}

/** Only addresses on the public internet: a link must not reach this server or its network. */
export function isPublicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family === 6) return globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
  return false;
}

const refused = () => new BadRequestException('That address is not on the public internet');

// checked at connection time, so a name cannot resolve to something else after the check
const publicLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '', 4);
    if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
      return callback(refused(), '', 4);
    }
    if (options.all) (callback as (e: null, a: typeof addresses) => void)(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
};

export type Fetched = { url: string; type: string; body: Buffer };

export function parseWebUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new BadRequestException('Enter a full link starting with http:// or https://');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new BadRequestException('Only plain http and https links are supported');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host)) throw refused();
  if (url.port && !['80', '443'].includes(url.port)) throw new BadRequestException('Only the standard web ports are allowed');
  return url;
}

export async function safeFetch(raw: string, redirects = 0): Promise<Fetched> {
  const url = parseWebUrl(raw);
  const send = url.protocol === 'https:' ? https : http;

  const result = await new Promise<Fetched | { redirect: string }>((resolve, reject) => {
    const req = send(
      url,
      {
        lookup: publicLookup,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'User-Agent': 'StudyChat-import', Accept: 'text/html,text/plain,application/pdf' },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          return resolve({ redirect: new URL(res.headers.location, url).href });
        }
        if (status !== 200) {
          res.resume();
          return reject(new BadRequestException(`The page answered with status ${status}`));
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) req.destroy(new BadRequestException('The page is larger than 5 MB'));
          else chunks.push(chunk);
        });
        res.on('error', reject);
        res.on('end', () =>
          resolve({ url: url.href, type: String(res.headers['content-type'] ?? ''), body: Buffer.concat(chunks) }),
        );
      },
    );
    req.on('error', reject);
    req.end();
  }).catch((error) => {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException('Could not load that link');
  });

  if ('redirect' in result) {
    if (redirects >= MAX_REDIRECTS) throw new BadRequestException('The link redirects too many times');
    return safeFetch(result.redirect, redirects + 1);
  }
  return result;
}
