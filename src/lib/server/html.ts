import sanitizeHtml from 'sanitize-html';
import { ApiError } from './http';

export const MAX_HTML_BYTES = 256 * 1024;
export const MAX_TITLE_LENGTH = 220;
export const DEFAULT_TITLE = 'Untitled document';
const align = { 'text-align': [/^(?:left|right|center|justify)$/] };

export function documentHtml(input: string): string {
  if (Buffer.byteLength(input) > MAX_HTML_BYTES) throw new ApiError(413, 'Document content is too large.');
  const clean = sanitizeHtml(input, {
    allowedTags: [
      'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'br', 'hr', 'strong', 'em', 'b', 'i', 's', 'strike',
      'del', 'u', 'mark', 'ol', 'ul', 'li', 'blockquote', 'pre', 'code', 'a', 'sub', 'sup',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'rel'],
      p: ['style'], h1: ['style'], h2: ['style'], h3: ['style'], h4: ['style'], h5: ['style'], h6: ['style'],
      ol: ['start'], th: ['colspan', 'rowspan'], td: ['colspan', 'rowspan'],
    },
    allowedStyles: { p: align, h1: align, h2: align, h3: align, h4: align, h5: align, h6: align },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'template', 'iframe', 'object', 'svg', 'math'],
    nestingLimit: 48,
    transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow' }) },
  }).trim();
  if (Buffer.byteLength(clean) > MAX_HTML_BYTES) throw new ApiError(413, 'Document content is too large.');
  return clean || '<p></p>';
}

export function cleanTitle(title: string): string {
  return Buffer.from(title.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim()).toString('utf8');
}
