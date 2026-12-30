// Makes compressed copies (.br and .gz) of the built web files, so the server can send them without compressing on every visit.
import { brotliCompressSync, gzipSync, constants } from 'node:zlib'; import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'; import { join } from 'node:path';
const root = new URL('../apps/web/dist/', import.meta.url).pathname; let n = 0, before = 0, after = 0;
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
for (const f of walk(root)) {
  if (!/\.(js|css|svg|html|json|webmanifest|txt)$/.test(f)) continue; const b = readFileSync(f); if (b.length < 1024) continue;
  const br = brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: b.length } }); writeFileSync(f + '.br', br); writeFileSync(f + '.gz', gzipSync(b, { level: 9 })); n++; before += b.length; after += br.length;
}
console.log(`Compressed ${n} files: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB with Brotli`);
