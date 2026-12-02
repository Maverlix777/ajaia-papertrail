export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const NO_STORE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

export function apiJson(data: unknown, status = 200, headers?: HeadersInit) {
  const merged = new Headers(headers);
  for (const [name, value] of Object.entries(NO_STORE)) merged.set(name, value);
  return Response.json(data, { status, headers: merged });
}

export function noContent(headers?: HeadersInit) {
  const merged = new Headers(headers);
  merged.set('Cache-Control', 'no-store');
  return new Response(null, { status: 204, headers: merged });
}

export async function api(run: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) return apiJson({ error: error.message }, error.status);
    return apiJson({ error: 'Internal server error.' }, 500);
  }
}

export function assertOrigin(request: Request): URL {
  const configured = process.env.APP_ORIGIN;
  let expected: URL;
  try {
    expected = new URL(configured || new URL(request.url).origin);
    if (!['http:', 'https:'].includes(expected.protocol) || expected.username || expected.password ||
        expected.pathname !== '/' || expected.search || expected.hash) throw new Error();
  } catch {
    throw new ApiError(503, 'Application origin is not configured correctly.');
  }
  // A public reverse proxy must pin the advertised origin rather than trust forwarded host headers.
  if (!configured && !['localhost', '127.0.0.1', '[::1]'].includes(expected.hostname)) {
    throw new ApiError(503, 'Application origin must be configured for non-local access.');
  }
  if (request.headers.get('origin') !== expected.origin) {
    throw new ApiError(403, 'Request origin is not allowed.');
  }
  return expected;
}

export function mediaType(request: Request) {
  return request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase();
}

export async function readBody(request: Request, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  const advertised = request.headers.get('content-length');
  if (advertised !== null) {
    if (!/^\d+$/.test(advertised)) throw new ApiError(400, 'Invalid content length.');
    if (Number(advertised) > maxBytes) throw new ApiError(413, 'Request body is too large.');
  }
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  // A single bounded buffer also avoids accumulating arbitrarily many tiny chunks.
  const result = new Uint8Array(maxBytes);
  let size = 0;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 15_000);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (timedOut) throw new ApiError(408, 'Reading the request body timed out.');
      if (done) return result.subarray(0, size);
      if (size + value.byteLength > maxBytes) {
        void reader.cancel().catch(() => {});
        throw new ApiError(413, 'Request body is too large.');
      }
      result.set(value, size);
      size += value.byteLength;
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'Could not read request body.');
  } finally {
    clearTimeout(timeout);
    reader.releaseLock();
  }
}

export async function readJson(request: Request, maxBytes = 4096): Promise<unknown> {
  if (mediaType(request) !== 'application/json') {
    throw new ApiError(415, 'Expected application/json.');
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await readBody(request, maxBytes)));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'Invalid JSON body.');
  }
}
