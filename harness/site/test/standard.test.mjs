// /standard/ says which texts the network implements. These tests compare what it shows with the places that decide it:
// ../sources.json (the pins), the node patch (the rules), the fixtures and vectors (the results), the runbook.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import {
  COMPARED_BIP,
  DRAFTS,
  EARLIER_RULES_COMMIT,
  GENESIS_HASH,
  GENESIS_TIME,
  HALVING_INTERVAL,
  INITIAL_SUBSIDY,
  MAGIC,
  NETWORK_NAME,
  PINNED_ON,
  REQUIRED_BIPS,
  RULES_VERSION,
  SOURCES,
  VERIFICATION,
} from '../lib/network.mjs';
import { esc, renderSite, unesc } from '../lib/pages.mjs';
import {
  COMPONENTS,
  KEY_TYPES,
  LEAF_VERSION,
  MAX_INITIAL_ELEMENT_BYTES,
  MAX_PATH_HASHES,
  STATELESS_SHRINCS_BYTES,
} from '../lib/wayscript.mjs';

const at = (path) => new URL(`../../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8');
const SOURCES_JSON = JSON.parse(read('sources.json'));
const PATCH = read('regtest-node/waystone-experimental-v31.3.patch');
const PATCH_SHA256 = createHash('sha256')
  .update(readFileSync(at('regtest-node/waystone-experimental-v31.3.patch')))
  .digest('hex');

const files = renderSite({
  siteUrl: 'http://127.0.0.1:4080/',
  appUrl: 'http://localhost:3001/',
  blockIntervalS: 30,
  corePatchSha256: PATCH_SHA256,
  brandingPatchSha256: 'b'.repeat(64),
  sourceRef: 'feat/x',
});
// Every rendering of the page: the site has one language today, and a translation would be another path that ends so.
const PAGES = Object.entries(files).filter(([path]) => path.endsWith('standard/index.html'));
/** The text as a reader sees it: no tags, one space for any white space. */
const textOf = (html) => unesc(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
/** The one match of `pattern` in the added lines of the node patch. */
const inPatch = (pattern) => {
  const found = [...PATCH.matchAll(new RegExp(`^\\+${pattern}`, 'gm'))];
  assert.equal(found.length, 1, `${pattern} in the node patch: ${found.length} matches`);
  return found[0].slice(1);
};
const onEveryPage = (check) => {
  assert.ok(PAGES.length > 0);
  for (const [path, html] of PAGES) check(html, textOf(html), path);
};

test('lib/network.mjs has the pins, headers and results of ../sources.json', () => {
  assert.equal(PINNED_ON, SOURCES_JSON.verifiedAt.slice(0, 10));
  assert.deepEqual(Object.keys(DRAFTS), Object.keys(SOURCES_JSON.drafts));
  for (const [name, { url, pullRequestUrl, ...draft }] of Object.entries(DRAFTS)) {
    assert.deepEqual(draft, SOURCES_JSON.drafts[name], name);
    assert.equal(pullRequestUrl, `https://github.com/${draft.repository}/pull/${draft.pullRequest}`);
    assert.equal(url, `https://github.com/${draft.repository}/blob/${draft.commit}/${draft.file}`);
  }
  const { repository, commit, bips } = SOURCES_JSON.requiredBips;
  assert.deepEqual(
    REQUIRED_BIPS.map(({ url, ...bip }) => bip),
    bips.map((bip) => ({ ...bip, repository, commit })),
  );
  const { url, ...compared } = COMPARED_BIP;
  assert.deepEqual(compared, SOURCES_JSON.comparedBip);
  for (const bip of [...REQUIRED_BIPS, COMPARED_BIP]) {
    assert.equal(bip.url, `https://github.com/${bip.repository}/blob/${bip.commit}/${bip.file}`);
  }
  assert.deepEqual(VERIFICATION, SOURCES_JSON.verification);
});

test('the BIPs listed as required are exactly the numbers in the Requires lines that are no draft of the list', () => {
  const drafts = Object.values(DRAFTS);
  const numbers = new Set(drafts.flatMap(({ requires }) => requires).filter((bip) => /^\d+$/.test(bip)));
  for (const { bip } of drafts) numbers.delete(bip);
  assert.deepEqual(REQUIRED_BIPS.map(({ bip }) => bip), [...numbers].sort());
});

test('the node patch enforces what lib/ says: drafts, rules version, chain, limits, key types, costs', () => {
  assert.equal(Number(inPatch('inline constexpr int RULES_VERSION\\{(\\d+)\\};')[0]), RULES_VERSION);
  assert.deepEqual(
    [...PATCH.matchAll(/^\+ {4}\{"(\w+)", "[^"]+", "([0-9a-f]{40})"\},$/gm)].map((m) => [m[1], m[2]]),
    Object.entries(DRAFTS).map(([name, { commit }]) => [name, commit]),
  );

  const [time, coins] = inPatch(' *genesis = CreateGenesisBlock\\((\\d+), 1, 0x207fffff, 1, (\\d+) \\* COIN\\);');
  assert.deepEqual([Number(time), Number(coins)], [GENESIS_TIME, INITIAL_SUBSIDY]);
  assert.equal(inPatch(' *assert\\(consensus\\.hashGenesisBlock == uint256\\{"([0-9a-f]{64})"\\}\\);')[0], GENESIS_HASH);
  assert.equal(Number(inPatch(' *consensus\\.nSubsidyHalvingInterval = (\\d+);')[0]), HALVING_INTERVAL);
  assert.equal([0, 1, 2, 3].map((i) => inPatch(` *pchMessageStart\\[${i}\\] = 0x(..);`)[0]).join(''), MAGIC);

  assert.equal(inPatch('inline constexpr uint8_t WAYSCRIPT_LEAF_VERSION\\{(0x..)\\};')[0], LEAF_VERSION);
  assert.equal(Number(inPatch('inline constexpr size_t P2MR_MAX_NODE_COUNT\\{(\\d+)\\};')[0]), MAX_PATH_HASHES);
  assert.equal(
    Number(inPatch('inline constexpr size_t WAYSCRIPT_MAX_INITIAL_ELEMENT_SIZE\\{(\\d+)\\};')[0]),
    MAX_INITIAL_ELEMENT_BYTES,
  );

  // The components: bit, key, signature and cost of each; SHRINCS has no fixed signature size and no fixed cost.
  const components = ['SECP256K1', 'SECP521R1', 'SHRINCS'].map((name) => {
    const bit = Number(inPatch(`inline constexpr uint8_t KEY_TYPE_${name}\\{(0x..)\\};`)[0]);
    const sums = inPatch(` {4}if \\(t & KEY_TYPE_${name}\\) \\{\\n((?:\\+ {8}out\\..*\\n)+)`)[0];
    const sum = (field) => {
      const found = new RegExp(`out\\.${field} \\+= (\\d+);`).exec(sums);
      return found && Number(found[1]);
    };
    return { bit, name, keyBytes: sum('key_data_size'), signatureBytes: sum('fixed_sig_size'), cost: sum('fixed_cost') };
  });
  assert.deepEqual(
    COMPONENTS.map((component) => ({ ...component, name: component.name.toUpperCase() })),
    components,
  );
  // Every value of the mask but 0 is a defined key type, and no other.
  const mask = components.reduce((all, { bit }) => all | bit, 0);
  const defined = Array.from({ length: 255 }, (_, i) => i + 1).filter((type) => (type & ~mask) === 0);
  assert.deepEqual(KEY_TYPES.map(({ type }) => Number(type)), defined);
});

test('the recorded results belong to this node patch, and to the vectors and cases of the repository', () => {
  assert.equal(PATCH_SHA256, VERIFICATION.patchSha256, 'the node patch changed: record a new run in ../sources.json');
  assert.ok(read('regtest-node/README.md').includes(PATCH_SHA256));
  const rows = (name) => read(`regtest-node/reference/drafts/${name}`).trim().split('\n').length - 1;
  assert.equal(rows('test-vectors.csv'), VERIFICATION.secp521r1Signatures.total);
  assert.equal(rows('point-test-vectors.csv'), VERIFICATION.secp521r1Points.total);
  const { cases } = JSON.parse(read('fixtures/wayscript-cases.json'));
  const valid = cases.filter(({ expect }) => expect === 'valid').length;
  const { total, passed, ...verdicts } = VERIFICATION.transactionsRulesOn;
  assert.deepEqual([total, passed, verdicts], [cases.length, cases.length, { valid, refused: cases.length - valid }]);
  assert.equal(VERIFICATION.transactionsRulesOff.total, cases.length);
});

test('/standard/: the status comes first, in plain words, without an endorsement', () => {
  onEveryPage((html, text, path) => {
    const first = textOf(/<h1>[\s\S]*?<h2>/.exec(html)[0]);
    for (const words of [
      'These are drafts, not active Bitcoin consensus.',
      'have no BIP number yet',
      'an own test network',
      'coins have no value',
      'does not mean that they endorse this network',
      NETWORK_NAME,
    ]) {
      assert.ok(first.includes(words), `${path}: ${words}`);
    }
    assert.ok(!/(endorsed|approved|accepted|backed|supported|recommended) by|official/i.test(text.split('Built from')[0]), path);
  });
});

test('/standard/: every text with its number, status, pull request, commit and pin date', () => {
  onEveryPage((html, text, path) => {
    const rows = [...html.matchAll(/<tr>((?:<td>[\s\S]*?<\/td>)+)<\/tr>/g)].map((m) => m[1]);
    for (const [name, draft] of Object.entries(DRAFTS)) {
      const row = rows.find((cells) => cells.includes(`<code>${name}</code>`));
      assert.ok(row, `${path}: ${name}`);
      const number = draft.bip === '?' ? 'none assigned (header: BIP: ? , Assigned: ? )' : `BIP ${draft.bip} (assigned ${draft.assigned})`;
      for (const shown of [draft.title, number, draft.status, draft.commit, PINNED_ON]) {
        assert.ok(textOf(row).includes(shown), `${path}: ${name}: ${shown}`);
      }
      for (const url of [draft.url, draft.pullRequestUrl]) assert.ok(row.includes(`href="${url}"`), `${path}: ${url}`);
    }
    for (const bip of REQUIRED_BIPS) {
      const row = rows.find((cells) => cells.includes(`href="${bip.url}"`));
      assert.ok(row && textOf(row).includes(bip.title) && textOf(row).includes(bip.status), `${path}: BIP ${bip.bip}`);
    }
    // No link to a text that can move, and no commit that is not one of the pins.
    assert.ok(!/\/(blob|tree)\/(?![0-9a-f]{40}\/|[0-9a-f]{40}")/.test(html), `${path}: a link without a commit`);
    const known = new Set([
      ...Object.values(DRAFTS).map(({ commit }) => commit),
      ...REQUIRED_BIPS.map(({ commit }) => commit),
      COMPARED_BIP.commit,
      VERIFICATION.commit,
      EARLIER_RULES_COMMIT,
      SOURCES.shrincs.commit,
    ]);
    const shown = new Set(html.match(/\b[0-9a-f]{40}\b/g));
    assert.deepEqual([...shown].sort(), [...known].sort(), path);
  });
});

test('/standard/: the rules, the seven key types and the own decisions show the values of lib/', () => {
  onEveryPage((html, text, path) => {
    const [rules, own] = html.split('What this network decided itself');
    for (const { type, publicKeyBytes, signatureBytes } of KEY_TYPES) {
      assert.match(
        rules,
        new RegExp(`<td><code>${type}</code></td><td>[^<]+</td><td>${publicKeyBytes} bytes</td><td>${signatureBytes} bytes</td>`),
        `${path}: ${type}`,
      );
    }
    assert.equal(rules.match(/<td><code>0x[0-9a-f]{2}<\/code><\/td>/g).length, KEY_TYPES.length, path);
    for (const value of [
      `<code>${LEAF_VERSION}</code>`,
      `0 to ${MAX_PATH_HASHES} hashes`,
      `${MAX_INITIAL_ELEMENT_BYTES} bytes`,
      ...COMPONENTS.filter(({ cost }) => cost).map(({ name, cost }) => `${cost} for ${name}`),
      `${STATELESS_SHRINCS_BYTES} when stateless`,
    ]) {
      assert.ok(rules.includes(value), `${path}: ${value}`);
    }
    assert.match(textOf(own), /not part of the drafts/, path);
    for (const value of [
      GENESIS_HASH,
      '2026-12-31',
      String(GENESIS_TIME),
      `<code>${MAGIC}</code>`,
      `${INITIAL_SUBSIDY} test coins`,
      `every ${HALVING_INTERVAL} blocks`,
      'every 30 seconds',
      '<code>0x43</code> (secp256k1 + secp521r1 + SHRINCS)',
      SOURCES.shrincs.commit,
      'no known deviation',
    ]) {
      assert.ok(own.includes(value), `${path}: ${value}`);
    }
    // Every rule names a section of a pinned text.
    const table = /<h2>What is implemented<\/h2>[\s\S]*?<\/table>/.exec(rules)[0];
    for (const row of table.match(/<tr>[\s\S]*?<\/tr>/g)) {
      assert.match(row, /<br><a href="https:\/\/github\.com\/[^"]+\/blob\/[0-9a-f]{40}\/[^"#]+#[a-z0-9_-]+">/, path);
    }
  });
});

test('/standard/: how to verify, the results, BIP 360, changes and history', () => {
  onEveryPage((html, text, path) => {
    const answer = JSON.stringify(Object.fromEntries(Object.entries(DRAFTS).map(([name, { commit }]) => [name, commit])), null, 2);
    for (const value of [
      `<code>${PATCH_SHA256}</code>`,
      `href="/node/waystone-experimental-v${SOURCES.core.version}.patch"`,
      SOURCES.core.sha256,
      esc(`"waystone_rules_version": ${RULES_VERSION}`),
      esc(`"waystone_drafts": ${answer}`),
      `href="${VERIFICATION.record}"`,
      `href="${COMPARED_BIP.url}"`,
      `href="${COMPARED_BIP.url}#script-validation"`,
      `href="${SOURCES.repository.url}/blob/${EARLIER_RULES_COMMIT}/harness/regtest-node/README.md"`,
    ]) {
      assert.ok(html.includes(value), `${path}: ${value}`);
    }
    for (const result of Object.values(VERIFICATION).filter((value) => value.total)) {
      assert.ok(text.includes(`${result.passed} of ${result.total}`), `${path}: ${result.passed} of ${result.total}`);
    }
    const { valid, refused } = VERIFICATION.transactionsRulesOn;
    assert.ok(text.includes(`${valid} mined, ${refused} refused`), path);
    assert.match(text, /version 0\.13\.0, read at commit .{0,60}is a separate draft by other authors\. This network does not implement it/, path);
    assert.match(text, /The network stays on the pinned commits/, path);
    assert.deepEqual(text.match(/Version \d+ \(current\)|DFX test network v2|First test rules/g), [
      `Version ${RULES_VERSION} (current)`,
      'DFX test network v2',
      'First test rules',
    ]);
  });
});

test('/standard/ is linked from the navigation of every page and from /network/ and /node/, and nginx serves it', () => {
  for (const [path, html] of Object.entries(files).filter(([name]) => name.endsWith('.html'))) {
    assert.match(html, /<nav>.*<a href="\/standard\/"( aria-current="page")?>Standard<\/a>/, path);
  }
  for (const path of ['network/index.html', 'node/index.html']) {
    assert.match(files[path].split('<main>')[1], /href="\/standard\/"/, path);
  }
  const nginx = read('site/nginx.conf.in');
  assert.match(nginx, /^ {4}location \^~ \/standard\/ \{ root @WWW@; \}$/m);
  assert.match(nginx, /^ {4}location = \/standard \{ return 301 \/standard\/; \}$/m);
});

test('the rollout runbook checks that /standard/ is served with a pinned commit', (t) => {
  // A copy of the harness in another repository has no runbook.
  const runbook = new URL('../../../docs/rollout-bip-drafts.md', import.meta.url);
  if (!existsSync(runbook)) {
    t.skip('no docs/rollout-bip-drafts.md');
    return;
  }
  const line = readFileSync(runbook, 'utf8').split('\n').find((l) => l.includes('waystone.info/standard/'));
  assert.ok(line?.includes(DRAFTS.waystone.commit), line);
});
