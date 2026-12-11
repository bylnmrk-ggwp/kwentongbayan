// Sets lines in a .env file's text: replaces each KEY=… line that is there, adds the others at the end, and keeps every
// other line (and the file's line endings) as it was.
export function setEnv(text, values) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text === '' ? [] : text.replace(/\r?\n$/, '').split(/\r?\n/);
  const left = new Map(Object.entries(values));
  const out = lines.map(line => {
    const key = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=/)?.[1];
    if (!key || !left.has(key)) return line;
    const v = left.get(key);
    left.delete(key);
    return `${key}=${v}`;
  });
  for (const [k, v] of left) out.push(`${k}=${v}`);
  return out.join(eol) + eol;
}
