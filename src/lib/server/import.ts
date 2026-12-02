import mammoth from 'mammoth';
import { marked } from 'marked';
import { boundedDocx } from './docx';
import { cleanTitle, DEFAULT_TITLE, documentHtml, MAX_HTML_BYTES, MAX_TITLE_LENGTH } from './html';
import { ApiError, mediaType, readBody } from './http';

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_UPLOAD_BYTES + 32 * 1024;

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export async function readImport(request: Request): Promise<{ title: string; html: string }> {
  if (mediaType(request) !== 'multipart/form-data') throw new ApiError(415, 'Expected a multipart file upload.');
  const body = await readBody(request, MAX_MULTIPART_BYTES);
  let form: FormData;
  try {
    form = await new Response(body, { headers: { 'Content-Type': request.headers.get('content-type')! } }).formData();
  } catch {
    throw new ApiError(400, 'Invalid multipart form.');
  }
  const files = form.getAll('file');
  const file = files[0];
  if (files.length !== 1 || !file || typeof file === 'string') throw new ApiError(400, 'Provide one file.');
  if (file.size === 0) throw new ApiError(400, 'The file is empty.');
  if (file.size > MAX_UPLOAD_BYTES) throw new ApiError(413, 'File is too large.');
  const filename = file.name.split(/[\\/]/).at(-1) || '';
  const extension = /\.([^.]+)$/.exec(filename)?.[1].toLowerCase();
  if (!extension || !['docx', 'md', 'markdown', 'txt', 'html', 'htm'].includes(extension)) {
    throw new ApiError(415, 'Choose a DOCX, Markdown, text, or HTML file.');
  }
  const title = cleanTitle(filename.slice(0, -(extension.length + 1)).slice(0, MAX_TITLE_LENGTH)) || DEFAULT_TITLE;
  const bytes = await file.arrayBuffer();
  let html: string;
  if (extension === 'docx') {
    const normalized = boundedDocx(Buffer.from(bytes));
    try {
      const result = await mammoth.convertToHtml({ buffer: normalized }, {
        externalFileAccess: false,
        // This conversion intentionally never reads images. Our HTML policy also drops the tag.
        convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
      });
      html = result.value;
    } catch {
      throw new ApiError(422, 'Could not read the DOCX document.');
    }
  } else {
    if (bytes.byteLength > MAX_HTML_BYTES) throw new ApiError(413, 'Document content is too large.');
    let text: string;
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/\r\n?/g, '\n');
    } catch {
      throw new ApiError(422, 'Text, Markdown, and HTML files must use UTF-8.');
    }
    if (extension === 'md' || extension === 'markdown') {
      try {
        html = marked.parse(text, { async: false, gfm: true });
      } catch {
        throw new ApiError(422, 'Could not read the Markdown document.');
      }
    } else if (extension === 'txt') {
      html = `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`;
    } else {
      html = text;
    }
  }
  return { title, html: documentHtml(html) };
}
