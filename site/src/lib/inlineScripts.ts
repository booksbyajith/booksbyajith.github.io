// Inline scripts must run before the page paints, so they can't be bundled. Each one's hash is
// added to the Content-Security-Policy in csp.ts; keep the text here so the two always match.

/** Tracking page opened from a private link: show "loading" straight away, not the empty form. */
export const TRACK_DIRECT_SCRIPT =
  "if(/\\/[0-9a-f]{32}$/i.test(decodeURIComponent(location.hash)))document.documentElement.dataset.trackDirect='true';";

export const INLINE_SCRIPTS = [TRACK_DIRECT_SCRIPT];
