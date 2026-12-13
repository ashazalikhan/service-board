const apiRoot = String(import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, { down = false, status = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    this.down = down;
    this.status = status;
  }
}

function resolveUrl(path) {
  if (!apiRoot) return path;
  return `${apiRoot}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function request(path, options = {}) {
  const { body, headers, ...rest } = options;
  let response;

  try {
    response = await fetch(resolveUrl(path), {
      ...rest,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(
      apiRoot
        ? `The status API is down. Nothing is reachable at ${apiRoot}.`
        : 'The status API is down. Nothing is reachable.',
      { down: true },
    );
  }

  let data = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      if (response.ok) {
        throw new ApiError('The status API returned an unreadable response.');
      }
    }
  }

  if (!response.ok) {
    const detail = data?.error || data?.message;
    throw new ApiError(
      detail
        ? `The status API returned an error (${response.status}): ${detail}`
        : `The status API returned an error (${response.status}).`,
      { status: response.status },
    );
  }

  return data ?? {};
}

export function getBoard() {
  return request('/api/board');
}

export function getServiceIncidents(slug) {
  return request(`/api/incidents?service=${encodeURIComponent(slug)}`);
}

export function createIncident(payload) {
  return request('/api/incidents', { method: 'POST', body: payload });
}

export function resolveIncident(id) {
  return request(`/api/incidents/${encodeURIComponent(id)}/resolve`, { method: 'POST' });
}

export function addIncidentNote(id, note) {
  return request(`/api/incidents/${encodeURIComponent(id)}/updates`, {
    method: 'POST',
    body: { note },
  });
}
