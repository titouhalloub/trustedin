// Fetches a public web page on behalf of a user without letting the request
// reach private, loopback or cloud-metadata addresses (SSRF protection).
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const blocked = new net.BlockList();
const blockedV4: Array<[string, number]> = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];
blockedV4.forEach(([address, prefix]) => blocked.addSubnet(address, prefix, 'ipv4'));
const blockedV6: Array<[string, number]> = [
  ['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20],
];
blockedV6.forEach(([address, prefix]) => blocked.addSubnet(address, prefix, 'ipv6'));

// Only global unicast IPv6 is allowed.
const globalV6 = new net.BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const version = net.isIP(address);
  if (version === 4) return !blocked.check(address, 'ipv4');
  if (version === 6) return globalV6.check(address, 'ipv6') && !blocked.check(address, 'ipv6');
  return false;
}

export type FetchedPage = { url: string; contentType: string; body: string };

type Options = {
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** Replaced only by tests. */
  isAllowedAddress?: (address: string) => boolean;
  /** Replaced only by tests. */
  allowAnyPort?: boolean;
};

function assertAllowedUrl(url: URL, isAllowed: (address: string) => boolean, allowAnyPort: boolean) {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('BLOCKED_URL');
  if (url.username || url.password) throw new Error('BLOCKED_URL');
  if (url.port && !allowAnyPort) throw new Error('BLOCKED_URL');
  // Node skips the DNS lookup for literal IP addresses, so check those here.
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && !isAllowed(host)) throw new Error('BLOCKED_ADDRESS');
}

function requestOnce(url: URL, isAllowed: (address: string) => boolean, maxBytes: number, signal: AbortSignal) {
  // Checking inside the lookup means the address we connect to is the one we validated.
  const lookup = (hostname: string, options: any, callback: any) => {
    const all: dns.LookupAllOptions = { ...options, all: true };
    dns.lookup(hostname, all, (error, addresses) => {
      if (error) return callback(error);
      if (!addresses.length || addresses.some((entry) => !isAllowed(entry.address))) {
        return callback(new Error('BLOCKED_ADDRESS'));
      }
      if (options?.all) return callback(null, addresses);
      return callback(null, addresses[0].address, addresses[0].family);
    });
  };

  return new Promise<{ status: number; location?: string; contentType: string; body: Buffer }>((resolve, reject) => {
    const client = url.protocol === 'https:' ? https : http;
    const request = client.request(url, {
      agent: false,
      lookup,
      signal,
      headers: {
        'User-Agent': 'TrustedInLinkPreview/1.0',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Encoding': 'identity',
      },
    }, (response) => {
      const status = response.statusCode || 0;
      const contentType = String(response.headers['content-type'] || '');
      const location = response.headers.location;
      const isPage = status >= 200 && status < 300 && /^(text\/html|application\/xhtml\+xml)/i.test(contentType);
      if (!isPage) {
        response.destroy();
        resolve({ status, location, contentType, body: Buffer.alloc(0) });
        return;
      }
      const chunks: Buffer[] = [];
      let size = 0;
      const finish = () => resolve({ status, contentType, body: Buffer.concat(chunks).subarray(0, maxBytes) });
      response.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
        size += chunk.length;
        // Preview tags live near the top of a page, so a truncated body is enough.
        if (size >= maxBytes) {
          finish();
          response.destroy();
        }
      });
      response.on('end', finish);
      response.on('error', reject);
    });
    // A "101 Switching Protocols" reply fires neither `response` nor `error`.
    request.on('upgrade', (response, socket) => {
      socket.destroy();
      resolve({ status: response.statusCode || 0, contentType: '', body: Buffer.alloc(0) });
    });
    request.on('error', reject);
    // Safety net: never leave the caller waiting. A no-op once the promise has settled.
    request.on('close', () => reject(new Error('CONNECTION_CLOSED')));
    request.end();
  });
}

export async function fetchPublicPage(rawUrl: string, options: Options = {}): Promise<FetchedPage> {
  const {
    timeoutMs = 5000,
    maxBytes = 512 * 1024,
    maxRedirects = 3,
    isAllowedAddress = isPublicAddress,
    allowAnyPort = false,
  } = options;
  const signal = AbortSignal.timeout(timeoutMs);
  let url = new URL(rawUrl);

  for (let redirects = 0; redirects <= maxRedirects; redirects += 1) {
    assertAllowedUrl(url, isAllowedAddress, allowAnyPort);
    const response = await requestOnce(url, isAllowedAddress, maxBytes, signal);
    if ([301, 302, 303, 307, 308].includes(response.status) && response.location) {
      url = new URL(response.location, url);
      continue;
    }
    if (response.status < 200 || response.status >= 300) throw new Error('BAD_STATUS');
    if (!response.body.length) throw new Error('NOT_A_PAGE');
    const charset = /charset=["']?([\w-]+)/i.exec(response.contentType)?.[1] || 'utf-8';
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(charset);
    } catch {
      decoder = new TextDecoder();
    }
    return { url: url.toString(), contentType: response.contentType, body: decoder.decode(response.body) };
  }
  throw new Error('TOO_MANY_REDIRECTS');
}
