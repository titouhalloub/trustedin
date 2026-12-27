import { isHttpUrl } from '@/lib/url';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(text: string): string {
  return text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|([a-z]{2,6}));/gi, (whole, hex, decimal, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(decimal);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  }).replace(/\s+/g, ' ').trim();
}

/** Attributes of every such tag. The page is untrusted, so the number of tags and the length of each are limited. */
function readTags(html: string, name: string): Record<string, string>[] {
  const found: Record<string, string>[] = [];
  const lower = html.toLowerCase();
  let at = lower.indexOf(`<${name}`);
  while (at !== -1 && found.length < 200) {
    const attributes: Record<string, string> = {};
    const pattern = /\s*([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?|\s*\//y;
    const text = html.slice(at + name.length + 1, at + 4000);
    for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
      if (match[1]) attributes[match[1].toLowerCase()] ??= match[2] ?? match[3] ?? match[4] ?? '';
    }
    found.push(attributes);
    at = lower.indexOf(`<${name}`, at + 1);
  }
  return found;
}

/** Title, description and picture of a web page, from the tags sites publish for this purpose. Null when it has no title. */
export function readPagePreview(html: string, pageUrl: string): { title: string; description: string; image: string } | null {
  const metas = readTags(html, 'meta');
  const meta = (...names: string[]) => {
    for (const name of names) {
      const tag = metas.find((m) => (m.property || m.name || '').toLowerCase() === name && m.content);
      if (tag) return decode(tag.content);
    }
    return '';
  };
  const title = meta('og:title', 'twitter:title') || decode(html.match(/<title[^>]{0,500}>([^<]{1,1000})/i)?.[1] || '');
  if (!title) return null;

  const icon = readTags(html, 'link').find((link) => /\bicon\b/i.test(link.rel || '') && link.href)?.href;
  let image = '';
  for (const candidate of [meta('og:image', 'og:image:url', 'twitter:image'), icon && decode(icon)]) {
    if (!candidate) continue;
    try { image = new URL(candidate, pageUrl).toString(); } catch { continue; }
    if (isHttpUrl(image)) break;
    image = '';
  }
  return { title: title.slice(0, 300), description: meta('og:description', 'twitter:description', 'description').slice(0, 600), image };
}
