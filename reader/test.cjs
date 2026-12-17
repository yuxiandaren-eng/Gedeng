// Smoke tests for the WebView2 tokenizer and the independent CC BY-SA index.
// Node 22+ provides the same Blob / DecompressionStream API used by the app.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const args = process.argv.slice(2);
const output = path.resolve(args[0] || 'build');

async function test() {
  globalThis.window = {};
  require(path.join(output, 'reader.js'));
  const kana = window.kanaEngine;
  assert.equal(typeof kana, 'function');
  assert.deepEqual(await kana(''), []);
  assert.deepEqual(await kana('本を読む'), [['本','hon'],['を','o'],['読む','yomu']]);
  assert.deepEqual(await kana('一人'), [['一人','hitori']]);
  assert.equal((await kana('今日は二人で歩きます。'))[2][1], 'futari');
  assert.equal((await kana('川は駅へ')).at(-1)[1], 'e');
  assert.equal((await kana('川は駅へ'))[1][1], 'wa');
  assert.equal(kana.romanize('ティー'), 'tī');
  const forms = await kana.morphemes('古い驛で歩きます');
  assert.equal(forms.map(t=>t.text).join(''), '古い驛で歩きます');
  assert.equal(forms[1].base, '駅');
  assert.equal(forms[3].base, '歩く');
  assert.equal(forms[3].form, '連用形');
  for (const input of ['駅 A 21.2% 🌿', 'あ'.repeat(257)]) {
    assert.equal((await kana.analyze(input)).map(t=>t.text).join(''), input);
  }

  const bytes = fs.readFileSync(path.join(output, 'study-lexicon.json.gz'));
  const json = zlib.gunzipSync(bytes);
  const words = JSON.parse(json);
  let indexes = 0;
  for (const row of Object.values(words)) {
    assert.ok(Array.isArray(row) && [2,3].includes(row.length));
    assert.ok(row.slice(0,2).every(s => typeof s === 'string'));
    for (const form of row[2] || []) {
      assert.ok(form.length === 3 && form.every(s => typeof s === 'string'));
      indexes++;
    }
  }
  assert.equal(words['今日'][0], 'きょう');
  assert.equal(words['雨'][1], '雨');
  assert.ok(words['歩く'][2].some(row => row[1].startsWith('5')));
  if (args.includes('--reference')) {
    const digest = require('node:crypto').createHash('sha256').update(json).digest('hex');
    assert.equal(digest, '2c8a50bd4c627c9a1f5c9efb3663637cca2b0cea20efdfbff551f3bf21867687');
  }
  console.log('Reader checks passed:', Object.keys(words).length, 'entries,', indexes, 'indexed forms');
}
test().catch(e => { console.error(e); process.exitCode = 1; });
