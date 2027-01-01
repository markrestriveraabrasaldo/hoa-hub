import { z } from 'zod';
import { pageHoa } from './page-hoa.ts';

/** What is wrong with one field of a form, as the backend reports it. */
export interface FieldProblem {
  readonly field: string;
  readonly message: string;
}

/**
 * A request that did not go through. `code` is the backend's fixed word for
 * the reason, and `message` is a plain sentence that can be shown as it is.
 */
export class ApiError extends Error {
  override readonly name = 'ApiError';

  readonly code: string;
  readonly fields: readonly FieldProblem[];

  constructor(code: string, message: string, fields: readonly FieldProblem[] = []) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

const errorBody = z.object({
  code: z.string(),
  message: z.string(),
  fields: z.array(z.object({ field: z.string(), message: z.string() })).default([]),
});

/** Says which HOA the page shows, for the server to compare with the one that is open. */
function withPageHoa(init: RequestInit): RequestInit {
  const hoaId = pageHoa();
  if (hoaId === null) {
    return init;
  }
  const headers = new Headers(init.headers);
  headers.set('x-page-hoa', String(hoaId));
  return { ...init, headers };
}

/**
 * The only place that calls `fetch` (WEB-7). Sends a request to a path under
 * `/api` and gives back the response. Throws `ApiError` for anything else,
 * including no connection.
 */
async function request(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, withPageHoa(init));
  } catch (error) {
    if (init.signal?.aborted === true) {
      throw error;
    }
    throw new ApiError('no_connection', 'No connection. Check your internet and try again.');
  }
  if (response.ok) {
    return response;
  }
  const body = errorBody.safeParse(await readJson(response));
  if (body.success) {
    throw new ApiError(body.data.code, body.data.message, body.data.fields);
  }
  // Not an answer of the backend. A server error comes while it starts again. Anything else,
  // such as a file that is too large, stays the same after a minute.
  throw response.status >= 500
    ? new ApiError('no_answer', 'The app is not answering. Wait a minute and try again.')
    : new ApiError('unexpected', 'Something went wrong. Please try again.');
}

/** Loads data and checks it has the shape the caller expects. */
export async function apiGet<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  const response = await request(path, signal === undefined ? {} : { signal });
  return schema.parse(await readJson(response));
}

/** Loads a file, such as a report to save. */
export async function apiGetFile(path: string): Promise<Blob> {
  return (await request(path, {})).blob();
}

/** Sends something that changes data. Gives back the response, for the few that answer with a body. */
export function apiPost(path: string, body?: object | FormData): Promise<Response> {
  return send('POST', path, body);
}

export function apiPatch(path: string, body: object | FormData): Promise<Response> {
  return send('PATCH', path, body);
}

export function apiPut(path: string, body: object): Promise<Response> {
  return send('PUT', path, body);
}

export function apiDelete(path: string): Promise<Response> {
  return send('DELETE', path);
}

/** A form goes as it is, because it may hold a file. Anything else goes as JSON. */
function send(method: string, path: string, body?: object | FormData): Promise<Response> {
  if (body instanceof FormData) {
    return request(path, { method, body });
  }
  return request(path, {
    method,
    // Lets the last request of a page that is being closed still arrive.
    ...(method === 'DELETE' ? { keepalive: true } : {}),
    ...(body === undefined
      ? {}
      : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
}

/** The body as JSON, or nothing when it is not JSON, such as a proxy's error page. */
export async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}
