import fetch, { RequestInit, Response } from 'node-fetch';

/**
 * Enhanced fetch with timeout support and subsystem-prefix logging.
 */
export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 10000,
): Promise<Response> {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  const start = Date.now();
  const timestamp = new Date().toISOString();
  console.error(
    `[${timestamp}] [FETCH] Calling: ${url} (Timeout: ${timeoutMs}ms)`,
  );

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal as RequestInit['signal'],
    });

    const duration = Date.now() - start;
    console.error(
      `[${new Date().toISOString()}] [FETCH] Response from ${url}: ${response.status} ${response.statusText} (${duration}ms)`,
    );

    return response;
  } catch (error: unknown) {
    const duration = Date.now() - start;
    const message = error instanceof Error ? error.message : String(error);
    const name = error instanceof Error ? error.name : 'UnknownError';
    
    if (name === 'AbortError') {
      console.error(
        `[${new Date().toISOString()}] [FETCH] Request to ${url} timed out after ${timeoutMs}ms`,
      );
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    console.error(
      `[${new Date().toISOString()}] [FETCH] Request to ${url} failed after ${duration}ms: ${message}`,
    );
    throw error;
  } finally {
    clearTimeout(id);
  }
}
