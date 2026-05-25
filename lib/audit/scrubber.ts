// Lightweight PII scrubber for audit payloads.
// Scope: enough patterns to demonstrate the principle (mask in logs, hash IDs)
// without becoming a regex zoo. Real systems should pair this with a typed
// "sensitive" wrapper on the field that produced the value.

const PATTERNS: { name: string; re: RegExp; replace: string }[] = [
  { name: 'email', re: /[\w.+-]+@[\w-]+\.[\w.-]+/g, replace: '[redacted:email]' },
  { name: 'ssn', re: /\b\d{3}-\d{2}-\d{4}\b/g, replace: '[redacted:ssn]' },
  { name: 'phone', re: /\b\+?\d[\d\s().-]{8,}\d\b/g, replace: '[redacted:phone]' },
  { name: 'apiKey', re: /\b(sk|pk|xox[abp])-[A-Za-z0-9_-]{16,}\b/g, replace: '[redacted:key]' },
  { name: 'bearer', re: /Bearer\s+[A-Za-z0-9._-]+/g, replace: 'Bearer [redacted]' },
];

function scrubString(s: string): string {
  let out = s;
  for (const p of PATTERNS) out = out.replace(p.re, p.replace);
  return out;
}

export function scrub(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return scrubString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map(scrub);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      // Keys named like secrets get fully masked regardless of value shape.
      if (/password|secret|token|api[_-]?key/i.test(k)) {
        out[k] = '[redacted]';
      } else {
        out[k] = scrub(v);
      }
    }
    return out;
  }
  return value;
}
