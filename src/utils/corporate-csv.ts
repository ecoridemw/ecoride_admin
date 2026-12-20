// Both corporate endpoints emit a fixed, single-line header. Keep the first
// file verbatim and never split data records, which can contain quoted newlines.
export async function combineCorporateCsv(files: Blob[]): Promise<Blob> {
  const [first, ...remaining] = files;
  if (!first) throw new Error('No corporate export data.');
  if (!remaining.length) return first;

  const parts: BlobPart[] = [first];
  let endsWithNewline = (await first.slice(-1).text()) === '\n';
  for (const file of remaining) {
    const text = await file.text();
    const headerEnd = text.indexOf('\n');
    if (headerEnd < 0 || headerEnd === text.length - 1) continue;
    if (!endsWithNewline) parts.push('\n');
    parts.push(text.slice(headerEnd + 1));
    endsWithNewline = text.endsWith('\n');
  }
  return new Blob(parts, { type: first.type });
}
