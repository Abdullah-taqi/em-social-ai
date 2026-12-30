// Checks the master document: every ID referenced exists, every original section is mapped, every relative doc link resolves.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
const t = readFileSync('docs/PRODUCT_REQUIREMENTS.md', 'utf8'), bad = [];
const defs = [...t.matchAll(/^\| (?:\*\*)?([A-Z]{2,4}-\d+) \|/gm)].map(m => m[1]).concat([...t.matchAll(/\(([A-Z]{2,4}-\d+), Beta\)/g)].map(m => m[1]));
const ds = [...t.matchAll(/^\| (D\d+) \|/gm)].map(m => m[1]), all = new Set([...defs, ...ds]);
if (all.size !== defs.length + ds.length) bad.push('duplicate IDs');
const map = t.slice(t.indexOf('## 21.'), t.indexOf('## 22.')), used = new Set();
for (const [, a, x, b, y] of map.matchAll(/([A-Z]{2,4}-)(\d+)(?: to ([A-Z]{2,4}-)(\d+))?/g)) for (let i = +x; i <= +(y ?? x); i++) used.add(a + i);
for (const f of readdirSync('docs')) for (const [id] of readFileSync('docs/' + f, 'utf8').matchAll(/\b(?:ACC|ONB|BRD|MED|STR|WK|CRE|NAT|QC|FMT|AUD|CAL|AUT|AST|IG|ANA|UX|ADM|PLN|COST|SEC|BRA|PLT|GOV)-\d+\b/g)) if (!all.has(id)) bad.push(`${f}: unknown ${id}`);
for (const id of used) if (!all.has(id)) bad.push('mapped but undefined ' + id);
const orphan = defs.filter(d => !used.has(d));
const subs = { 28: 10, 29: 11, 30: 9, 31: 12, 32: 10 };
for (let s = 1; s <= 32; s++) { if (subs[s]) for (let i = 1; i <= subs[s]; i++) map.includes(`\n| ${s}.${i} `) || bad.push(`section ${s}.${i} unmapped`); else map.includes(`\n| ${s} `) || bad.push(`section ${s} unmapped`); }
for (const f of ['README.md', 'CLAUDE.md', ...readdirSync('docs').map(d => 'docs/' + d)]) for (const [, l] of readFileSync(f, 'utf8').matchAll(/\]\((?!http|#)([^)]+)\)/g)) existsSync(new URL(l, `file://${process.cwd()}/${f}`)) || bad.push(`${f}: broken link ${l}`);
console.log(`${defs.length} requirements, ${ds.length} decisions. New requirements with no direct source: ${orphan.join(', ') || 'none'}`);
console.log(bad.length ? 'PROBLEMS:\n' + bad.join('\n') : 'All sections mapped, all IDs and links valid'); process.exit(bad.length ? 1 : 0);
