/**
 * Base URL for backend API requests, normalized without a trailing slash.
 */
export const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE ||
  process.env.API_BASE ||
  "http://localhost:5000/api"
).replace(/\/+$/, "");

/**
 * Safely parses a fetch Response as JSON, throwing a descriptive error if the
 * response is non-OK or returns non-JSON content (e.g., an HTML error page).
 */
export async function parseJsonResponse<T = unknown>(response: Response): Promise<T> {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    const text = await response.text();
    throw new Error(
      `API returned non-JSON response (${response.status} ${response.statusText}): ${text.slice(0, 120)}`
    );
  }
  const data = await response.json();
  if (!response.ok) {
    const errObj = data as { error?: string; message?: string };
    throw new Error(errObj?.error || errObj?.message || `Request failed with status ${response.status}`);
  }
  return data as T;
}
