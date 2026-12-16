/**
 * Returns the url only if it is a same-origin internal path (single leading slash,
 * no backslashes or control characters); otherwise null (D-06).
 */
export function safeReturnUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  return /^\/(?![\/\\])[^\\\u0000-\u001f\u007f]*$/.test(url) ? url : null;
}
