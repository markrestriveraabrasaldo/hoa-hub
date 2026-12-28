/** Whether the backend answered its health route. */
export type ApiStatus = 'connected' | 'unreachable';

const HEALTH_PATH = '/api/health';

/**
 * Asks the backend whether it is running. Any failure, including no
 * connection, is reported as `unreachable` instead of thrown.
 */
export async function fetchApiStatus(signal: AbortSignal): Promise<ApiStatus> {
  try {
    const response = await fetch(HEALTH_PATH, { signal });
    if (!response.ok) {
      return 'unreachable';
    }
    const body: unknown = await response.json();
    return isHealthy(body) ? 'connected' : 'unreachable';
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    return 'unreachable';
  }
}

function isHealthy(body: unknown): boolean {
  return typeof body === 'object' && body !== null && 'status' in body && body.status === 'ok';
}
