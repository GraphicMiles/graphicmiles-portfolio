// A 200 is not enough: the previous release can return a perfectly valid page.
// Run from the authoring tree after a production deploy. No token is required.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const wanted = digest(await readFile(new URL('../../index.html', import.meta.url)));
const url = 'https://designedbymiles.vercel.app/colise';
try {
  const res = await fetch(url, {headers:{'Cache-Control':'no-cache',Accept:'text/html'},signal:AbortSignal.timeout(15000)});
  const actual = digest(Buffer.from(await res.arrayBuffer()));
  const ok = res.status === 200 && actual === wanted;
  console.log(`${ok ? 'LIVE' : 'NOT VERIFIED'} ${url}\nHTTP ${res.status}\nrelease: ${wanted}\npublic:  ${actual}`);
  if (!ok) process.exitCode = 1;
} catch (error) {
  console.error(`Could not verify ${url}: ${error.message}`);
  process.exitCode = 1;
}
