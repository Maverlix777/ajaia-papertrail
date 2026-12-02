import type { Doc } from '../contracts';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function unescape(text: string): string {
  return text.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d+|#x[\da-f]+);/gi, (entity) => {
    const value = entity.slice(1, -1).toLowerCase();
    if (!value.startsWith('#')) return ENTITIES[value] ?? entity;
    const point = value[1] === 'x' ? parseInt(value.slice(2), 16) : Number(value.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '\ufffd';
  }).replace(/\u00a0/g, ' ');
}

/** Input is the sanitizer's canonical HTML, not arbitrary markup. Link labels survive but URLs do not. */
export function plainText(html: string): string {
  const tokens = html.matchAll(/<(?:[^"'>]|"[^"]*"|'[^']*')*>|[^<]+/g);
  const lists: { ordered: boolean; count: number }[] = [];
  let output = '';
  let inCode = false;
  let inCell = false;
  let nextCell = false;
  let linePrefix = '';
  const trimTrailingSpaces = () => {
    let end = output.length;
    while (end > 0 && (output[end - 1] === ' ' || output[end - 1] === '\t')) end--;
    if (end !== output.length) output = output.slice(0, end);
  };
  const lineBreak = (count = 1) => {
    trimTrailingSpaces();
    if (output && !output.endsWith('\n'.repeat(count))) output += output.endsWith('\n') ? '\n' : '\n'.repeat(count);
  };
  for (const [token] of tokens) {
    if (!token.startsWith('<')) {
      const decoded = unescape(token);
      const text = inCode ? decoded : decoded.replace(/\s+/g, ' ');
      if (!text.trim() && !inCode) {
        if (output && !/\s/.test(output[output.length - 1])) output += ' ';
        continue;
      }
      if (linePrefix) {
        output += linePrefix;
        linePrefix = '';
      }
      output += !inCode && (!output || /\s/.test(output[output.length - 1])) ? text.trimStart() : text;
      continue;
    }
    const tag = /^<(\/?)([a-z0-9]+)/i.exec(token);
    if (!tag) continue;
    const closing = tag[1] === '/';
    const name = tag[2];
    if (name === 'pre') { lineBreak(2); inCode = !closing; }
    else if (name === 'br') {
      trimTrailingSpaces();
      if (output) output += '\n';
    } else if (name === 'hr') { lineBreak(2); output += '---'; lineBreak(2); }
    else if (name === 'ul' || name === 'ol') {
      lineBreak();
      if (closing) lists.pop();
      else lists.push({ ordered: name === 'ol', count: Number(/\bstart="(-?\d{1,6})"/.exec(token)?.[1] ?? 1) });
    } else if (name === 'li') {
      lineBreak();
      const list = lists.at(-1);
      linePrefix = closing ? '' : '  '.repeat(Math.max(0, lists.length - 1)) + (list?.ordered ? `${list.count++}. ` : '- ');
    } else if (name === 'tr') {
      lineBreak();
      nextCell = false;
    } else if (name === 'td' || name === 'th') {
      inCell = !closing;
      if (!closing) {
        if (nextCell) output += '\t';
        nextCell = true;
      }
    } else if (name === 'p' || /^h[1-6]$/.test(name) || name === 'blockquote' || name === 'table') {
      if (!inCell) lineBreak(lists.length ? 1 : 2);
    }
  }
  return output.trim();
}

function attachmentName(title: string): string {
  const cleaned = Buffer.from(title.replace(/[\u0000-\u001f\u007f-\u009f/\\]/g, '_')).toString('utf8');
  const fallback = cleaned.replace(/[^a-zA-Z0-9 ._()-]/g, '_') || 'document';
  const encoded = encodeURIComponent(cleaned || 'document').replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`);
  return `attachment; filename="${fallback}.txt"; filename*=UTF-8''${encoded}.txt`;
}

export function exportText(doc: Doc): Response {
  const text = plainText(doc.html);
  return new Response(text ? `${text}\n` : '', {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': attachmentName(doc.title),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
