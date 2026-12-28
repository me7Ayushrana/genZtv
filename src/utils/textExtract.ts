/**
 * Lightweight client-side text extraction helpers for Notes (HTML) and local PDFs.
 * Keeps bundle size minimal (zero external PDF parser dependency).
 */

export const htmlToPlainText = (html: string | undefined): string => {
  if (!html) return '';
  const withBreaks = html
    .replace(/<\/(p|div|li|h[1-6]|tr|br)\s*>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n');

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(withBreaks, 'text/html');
    return (doc.body.textContent || '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  return withBreaks
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const unescapePdfLiteral = (raw: string): string => {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\');
};

const extractStringsFromContentStream = (stream: string): string => {
  const chunks: string[] = [];
  // Extract text inside PDF string literals followed by Tj or inside TJ arrays
  const tjMatches = stream.match(/\((?:\\.|[^\\()])*\)\s*Tj/g);
  if (tjMatches) {
    for (const m of tjMatches) {
      const inner = m.slice(1, m.lastIndexOf(')'));
      chunks.push(unescapePdfLiteral(inner));
    }
  }
  const arrayMatches = stream.match(/\[[^\]]*\]\s*TJ/g);
  if (arrayMatches) {
    for (const arr of arrayMatches) {
      const literals = arr.match(/\((?:\\.|[^\\()])*\)/g);
      if (literals) {
        chunks.push(literals.map((l) => unescapePdfLiteral(l.slice(1, -1))).join(''));
      }
    }
  }
  return chunks.join(' ');
};

const inflateBytes = async (bytes: Uint8Array): Promise<string | null> => {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const ds = new DecompressionStream('deflate');
    const stream = new Blob([copy]).stream().pipeThrough(ds);
    const text = await new Response(stream).text();
    return text;
  } catch {
    return null;
  }
};

/**
 * Best-effort extraction of embedded text streams from a local PDF Blob.
 * Returns empty text for image-only scanned PDFs or unsupported encodings.
 */
export const extractTextFromPdfBlob = async (blob: Blob): Promise<string> => {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const latin1 = new TextDecoder('latin1').decode(bytes);
  const parts: string[] = [];

  // Scan up to 120 streams to keep UI responsive
  const streamRegex = /stream\r?\n/g;
  let match: RegExpExecArray | null;
  let scanned = 0;

  while ((match = streamRegex.exec(latin1)) !== null && scanned < 120) {
    scanned += 1;
    const start = match.index + match[0].length;
    const end = latin1.indexOf('endstream', start);
    if (end === -1) break;

    let trimEnd = end;
    if (latin1[trimEnd - 1] === '\n') trimEnd -= 1;
    if (latin1[trimEnd - 1] === '\r') trimEnd -= 1;
    if (trimEnd <= start || trimEnd - start > 2 * 1024 * 1024) continue;

    const headerSlice = latin1.slice(Math.max(0, match.index - 220), match.index);
    const rawSlice = bytes.subarray(start, trimEnd);

    let decoded: string | null = null;
    if (/\/FlateDecode/i.test(headerSlice)) {
      decoded = await inflateBytes(rawSlice);
    } else if (!/\/DCTDecode|\/JPXDecode|\/CCITTFaxDecode/i.test(headerSlice)) {
      decoded = latin1.slice(start, trimEnd);
    }

    if (decoded && /BT\b[\s\S]*\bET/.test(decoded)) {
      const extracted = extractStringsFromContentStream(decoded);
      if (extracted.trim()) parts.push(extracted);
    }
  }

  return parts
    .join('\n')
    .replace(/[^\x20-\x7E\n\r\t\u00A0-\u024F]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};
