/**
 * Strict lightweight server-side HTML/rich-text sanitizer.
 * Strips script/style/iframe/object tags, inline event handlers, and unsafe URI schemes
 * without requiring heavy native DOM dependencies.
 */

const ALLOWED_TAGS = new Set([
  'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'blockquote',
  'code', 'pre', 'a', 'hr', 'span',
]);

const VOID_TAGS = new Set(['br', 'hr']);

const DANGEROUS_BLOCK_REGEX = /<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|link|base|svg|math)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi;
const DANGEROUS_SINGLE_REGEX = /<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|link|base|svg|math)[^>]*\/?\s*>/gi;

const isSafeHref = (href = '') => {
  const cleaned = String(href).replace(/[\u0000-\u0020\u007F]/g, '').trim().toLowerCase();
  if (!cleaned) return false;
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://') || cleaned.startsWith('mailto:') || cleaned.startsWith('/')) {
    return true;
  }
  return false;
};

/**
 * Sanitizes rich text HTML down to a strict formatting subset.
 */
export const sanitizeRichText = (input = '') => {
  if (input === null || input === undefined) return '';
  let html = String(input);

  // Strip comments and dangerous blocks first
  html = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(DANGEROUS_BLOCK_REGEX, '')
    .replace(DANGEROUS_SINGLE_REGEX, '');

  // Filter tags and attributes explicitly
  html = html.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) {
      return '';
    }
    const isClosing = full.startsWith('</');
    if (isClosing) {
      return VOID_TAGS.has(tag) ? '' : `</${tag}>`;
    }
    if (tag === 'a') {
      const hrefMatch = rawAttrs.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const rawHref = hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '') : '';
      if (isSafeHref(rawHref)) {
        const escapedHref = rawHref.replace(/"/g, '&quot;');
        return `<a href="${escapedHref}" target="_blank" rel="noopener noreferrer">`;
      }
      return '<a>';
    }
    return VOID_TAGS.has(tag) ? `<${tag} />` : `<${tag}>`;
  });

  return html.trim();
};

/**
 * Strips all HTML tags cleanly for plain-text excerpts or subjects.
 */
export const sanitizePlainText = (input = '') => {
  if (input === null || input === undefined) return '';
  return String(input)
    .replace(DANGEROUS_BLOCK_REGEX, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
};

export default { sanitizeRichText, sanitizePlainText };
