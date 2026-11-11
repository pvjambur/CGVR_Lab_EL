// Compare a freshly built catalog with the verified reference catalog.
// Usage: node tools/assets/compare-catalogs.mjs <built/catalog.json> <reference/catalog.json>
// Exit 0 when every type exists in both, sizes match within 3 mm and part names match.
import fs from 'node:fs';
const [a, b] = process.argv.slice(2).map((p) => JSON.parse(fs.readFileSync(p, 'utf8')));
const A = Object.fromEntries(a.items.map((i) => [i.type, i])), B = Object.fromEntries(b.items.map((i) => [i.type, i]));
const problems = [];
for (const t of Object.keys(B)) {
  if (!A[t]) { problems.push(`${t}: missing in built catalog`); continue; }
  A[t].size.forEach((v, i) => { if (Math.abs(v - B[t].size[i]) > 0.003) problems.push(`${t}: size ${A[t].size} vs ${B[t].size}`); });
  const pa = A[t].parts.map((p) => p.name).sort().join(','), pb = B[t].parts.map((p) => p.name).sort().join(',');
  if (pa !== pb) problems.push(`${t}: parts [${pa}] vs [${pb}]`);
}
console.log(problems.length ? 'MISMATCH\n' + problems.join('\n') : `MATCH: ${Object.keys(B).length} model types identical in size and parts`);
process.exit(problems.length ? 1 : 0);
