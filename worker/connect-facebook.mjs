// Connects the Kwentong Bayan Facebook page for the nightly report, run by the owner on the PC:
//   double-click worker\connect-facebook.cmd   (or: node connect-facebook.mjs)
// It asks for the long-lived User token (made in the Graph API Explorer and extended in the Access Token Debugger,
// docs/facebook-page-token.md), finds the page's own Page token with it, checks that token does not expire, and writes
// FB_PAGE_ID and FB_PAGE_TOKEN into worker\.env. The token is typed in hidden, never shown and goes only to
// graph.facebook.com.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { GRAPH, readPage } from './lib/facebook.mjs';
import { setEnv } from './lib/env.mjs';

const ENV = fileURLToPath(new URL('.env', import.meta.url));

// Reads a line without echoing it, so the token never shows on the screen.
function hidden(question) {
  return new Promise(resolve => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = s => { if (s.includes(question)) process.stdout.write(s); };
    rl.question(question, answer => { rl.close(); process.stdout.write('\n'); resolve(answer.trim()); });
  });
}
const ask = question => new Promise(resolve => {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.question(question, a => { rl.close(); resolve(a.trim()); });
});

async function graph(path, params) {
  const url = new URL(`${GRAPH}/${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const body = await (await fetch(url)).json();
  if (body.error) throw new Error(body.error.message);
  return body;
}

try {
  console.log('Ikonekta ang Facebook page para sa gabi-gabing report.\n');
  const user = await hidden('I-paste ang extended token (hindi ito lalabas sa screen), tapos Enter: ');
  if (!user) throw new Error('Walang token na na-paste.');
  const { data: pages = [] } = await graph('me/accounts', { fields: 'id,name,access_token', access_token: user });
  if (!pages.length) throw new Error('Walang page na nakita. Sa "Generate Access Token", piliin ang Kwentong Bayan page.');
  let page = pages.length === 1 ? pages[0] : pages.find(p => /kwentong\s*bayan/i.test(p.name));
  if (!page) {
    pages.forEach((p, i) => console.log(`  ${i + 1}. ${p.name}`));
    page = pages[Number(await ask('Alin ang page? I-type ang numero: ')) - 1];
    if (!page) throw new Error('Walang napiling page.');
  }
  const info = (await graph('debug_token', { input_token: page.access_token, access_token: page.access_token })).data ?? {};
  if (info.expires_at) {
    throw new Error('Mag-e-expire ang token na ito. Sa Access Token Debugger, pindutin muna ang "Extend Access Token", at ang bagong token ang i-paste dito.');
  }
  const scopes = info.scopes ?? [];
  const missing = ['pages_read_engagement', 'read_insights'].filter(s => !scopes.includes(s));
  if (missing.length) console.log(`Paalala: kulang ang permission na ${missing.join(' at ')}; baka kulang ang mababasa.`);
  const test = await readPage({ pageId: page.id, token: page.access_token });
  const before = existsSync(ENV) ? readFileSync(ENV, 'utf8') : '';
  writeFileSync(ENV, setEnv(before, { FB_PAGE_ID: page.id, FB_PAGE_TOKEN: page.access_token }));
  console.log(`\nAyos! Nakakonekta na ang "${page.name}": ${test.page.followers ?? '?'} followers, ${test.reels.length} reels nabasa.`);
  console.log('Naka-save na sa worker\\.env. Sabihin kay Claude: "tapos na".');
} catch (e) {
  console.log(`\nHindi natuloy: ${e.message}`);
  process.exitCode = 1;
}
