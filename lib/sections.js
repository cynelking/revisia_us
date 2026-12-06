// Découpe un résumé (titres "#", "##"…) en parties. Utilisé côté serveur et côté navigateur : même découpage partout.
export function splitSections(text = '') {
  const out = [];
  let cur = null;
  for (const line of String(text).split('\n')) {
    const m = line.match(/^#{1,4}\s+(.*)$/);
    if (m) { cur = { title: m[1].trim(), body: '' }; out.push(cur); continue; }
    if (!cur) { if (!line.trim()) continue; cur = { title: 'Introduction', body: '' }; out.push(cur); }
    cur.body += `${line}\n`;
  }
  return out.map(s => ({ ...s, body: s.body.trim() })).filter(s => s.body);
}
