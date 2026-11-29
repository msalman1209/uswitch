/**
 * Normalizes an API base URL: trims whitespace, strips trailing slashes,
 * and prepends https:// (or http:// for localhost) if protocol is omitted.
 */
export function normalizeApiBase(raw?: string): string {
  const value = (raw || "http://localhost:5000/api").trim().replace(/\/+$/, "");
  if (/^https?:\/\//i.test(value) || value.startsWith("/")) {
    return value;
  }
  const protocol = /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(value) ? "http://" : "https://";
  return `${protocol}${value}`;
}

/**
 * Base URL for backend API requests.
 */
export const API_BASE = normalizeApiBase(
  process.env.NEXT_PUBLIC_API_BASE || process.env.API_BASE
);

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
