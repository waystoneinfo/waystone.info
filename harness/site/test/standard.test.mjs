// /standard/ says which texts the network implements. These tests compare what it shows with the places that decide it:
// ../sources.json (the pins), the node patch (the rules), the fixtures and vectors (the results), the runbook.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeSegwitAddress, encodeSegwitAddress } from '../lib/bech32.mjs';
import {
  BLOCK_INTERVAL_S,
  BURN_ADDRESS,
  CHAIN,
  COMPARED_BIP,
  DEFINITION,
  DEFINITION_FORMAT,
  DRAFTS,
  EARLIER_RULES_COMMIT,
  GENESIS_HASH,
  GENESIS_HEADER,
  GENESIS_TIME,
  HALVING_INTERVAL,
  INITIAL_SUBSIDY,
  MAGIC,
  NETWORK_NAME,
  PINNED_ON,
  POLICY,
  REQUIRED_BIPS,
  RULES_FROM_HEIGHT,
  RULES_OPTION,
  RULES_VERSION,
  SOURCES,
  VERIFICATION,
} from '../lib/network.mjs';
import { esc, renderSite, unesc } from '../lib/pages.mjs';
import { COINBASE_MATURITY } from '../lib/queue.mjs';
import { bytesToHex, compactSize, hexToBytes, taggedHash } from '../lib/tx.mjs';
import {
  ANNEX_PREFIX,
  BUDGET,
  COMPONENTS,
  HASH_TYPES,
  KEY_TYPES,
  LEAF_VERSION,
  LEAF_VERSION_BYTES,
  MAX_INITIAL_ELEMENT_BYTES,
  MAX_PATH_HASHES,
  MAX_PUSH_BYTES,
  MERKLE,
  OUTPUT,
  PATH_HASH_BYTES,
  SHRINCS_CONTEXT,
  SIGNATURE_MESSAGE,
  STATEFUL_SHRINCS_BYTES,
  STATELESS_SHRINCS_BYTES,
  WALLET_PROFILE,
} from '../lib/wayscript.mjs';

const at = (path) => new URL(`../../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), 'utf8');
const SOURCES_JSON = JSON.parse(read('sources.json'));
const PATCH = read('regtest-node/waystone-experimental-v31.3.patch');
const PATCH_SHA256 = createHash('sha256')
  .update(readFileSync(at('regtest-node/waystone-experimental-v31.3.patch')))
  .digest('hex');
const DEFINITION_SHA256 = createHash('sha256').update(readFileSync(at('sources.json'))).digest('hex');

const values = {
  siteUrl: 'http://127.0.0.1:4080/',
  appUrl: 'http://localhost:3001/',
  blockIntervalS: BLOCK_INTERVAL_S,
  corePatchSha256: PATCH_SHA256,
  brandingPatchSha256: 'b'.repeat(64),
  definitionSha256: DEFINITION_SHA256,
  sourceRef: 'feat/x',
};
const files = renderSite(values);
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

/** The whole of ../sources.json as lib/ and the node patch say it: a value or a field in only one place fails. */
function definitionOfLib() {
  const without = ({ url, pullRequestUrl, ...rest }) => rest;
  const [{ repository, commit }] = REQUIRED_BIPS;
  return {
    formatVersion: DEFINITION_FORMAT,
    definition: DEFINITION,
    network: NETWORK_NAME,
    rulesVersion: RULES_VERSION,
    verifiedAt: SOURCES_JSON.verifiedAt, // its day is PINNED_ON, see the test
    chain: {
      base: CHAIN,
      rulesFromHeight: RULES_FROM_HEIGHT,
      genesis: { hash: GENESIS_HASH, time: GENESIS_TIME, ...GENESIS_HEADER },
      messageStart: MAGIC,
      initialSubsidySats: INITIAL_SUBSIDY * 100_000_000,
      halvingInterval: HALVING_INTERVAL,
      coinbaseMaturity: COINBASE_MATURITY,
    },
    // How the producer works; /standard/ says that it is no rule.
    production: { normative: false, defaultBlockIntervalSeconds: BLOCK_INTERVAL_S, burnAddress: BURN_ADDRESS },
    policy: POLICY,
    output: OUTPUT,
    controlBlock: { leafVersionBytes: LEAF_VERSION_BYTES, pathHashBytes: PATH_HASH_BYTES, maxPathHashes: MAX_PATH_HASHES },
    merkle: MERKLE,
    leafVersion: LEAF_VERSION,
    annexPrefix: ANNEX_PREFIX,
    components: COMPONENTS.map(({ bit, keyBytes, ...rest }) => ({
      bit: `0x${bit.toString(16).padStart(2, '0')}`,
      publicKeyBytes: keyBytes,
      ...rest,
    })),
    shrincs: {
      statelessSignatureBytes: STATELESS_SHRINCS_BYTES,
      statefulSignatureBytes: STATEFUL_SHRINCS_BYTES,
      context: SHRINCS_CONTEXT,
    },
    keyTypes: KEY_TYPES.map(({ type, components, ...rest }) => ({ id: type, name: components, ...rest })),
    hashTypes: HASH_TYPES,
    signatureMessage: SIGNATURE_MESSAGE,
    limits: { initialElementBytes: MAX_INITIAL_ELEMENT_BYTES, scriptPushBytes: MAX_PUSH_BYTES },
    budget: BUDGET,
    walletProfile: WALLET_PROFILE,
    node: {
      coreVersion: SOURCES.core.version,
      coreUrl: SOURCES.core.url,
      coreSha256: SOURCES.core.sha256,
      patch: SOURCES.core.patch,
      patchSha256: PATCH_SHA256,
      option: RULES_OPTION,
      shrincsRepository: SOURCES.shrincs.name,
      shrincsCommit: SOURCES.shrincs.commit,
    },
    drafts: Object.fromEntries(Object.entries(DRAFTS).map(([name, draft]) => [name, without(draft)])),
    requiredBips: {
      repository,
      commit,
      bips: REQUIRED_BIPS.map(({ bip, title, status, file }) => ({ bip, title, status, file })),
    },
    comparedBip: without(COMPARED_BIP),
    verification: VERIFICATION,
  };
}

test('../sources.json and lib/ say the same, field for field', () => {
  assert.deepEqual(SOURCES_JSON, definitionOfLib());
  assert.equal(PINNED_ON, SOURCES_JSON.verifiedAt.slice(0, 10));
  assert.deepEqual(Object.keys(DRAFTS), Object.keys(SOURCES_JSON.drafts));
  for (const { url, pullRequestUrl, ...draft } of Object.values(DRAFTS)) {
    assert.equal(pullRequestUrl, `https://github.com/${draft.repository}/pull/${draft.pullRequest}`);
    assert.equal(url, `https://github.com/${draft.repository}/blob/${draft.commit}/${draft.file}`);
  }
  for (const bip of [...REQUIRED_BIPS, COMPARED_BIP]) {
    assert.deepEqual([bip.repository, bip.commit], [REQUIRED_BIPS[0].repository, REQUIRED_BIPS[0].commit]);
    assert.equal(bip.url, `https://github.com/${bip.repository}/blob/${bip.commit}/${bip.file}`);
  }
});

test('the derived values of ../sources.json follow from the others', () => {
  const { output, walletProfile, keyTypes, production, limits } = SOURCES_JSON;
  // OP_2 and the push, and the first characters of an address of that version.
  assert.equal(output.scriptPubKeyPrefix, Buffer.of(0x50 + output.witnessVersion, output.programBytes).toString('hex'));
  for (const byte of [0x00, 0xff]) {
    const address = encodeSegwitAddress(output.hrp, output.witnessVersion, new Uint8Array(output.programBytes).fill(byte));
    assert.ok(address.startsWith(output.addressPrefix), address);
  }
  assert.equal(decodeSegwitAddress(production.burnAddress, output.hrp).version, 0);

  // The script of the wallet profile: OP_PUSHDATA1, the length of the key, the key, OP_CHECKSIG.
  const key = keyTypes.find(({ id }) => id === walletProfile.keyType);
  assert.equal(walletProfile.scriptPrefix, Buffer.of(0x4c, key.publicKeyBytes).toString('hex'));
  assert.equal(walletProfile.scriptBytes, 2 + key.publicKeyBytes + 1);
  assert.equal(`0x${walletProfile.controlBlock}`, SOURCES_JSON.leafVersion);
  assert.ok(SOURCES_JSON.hashTypes.includes(walletProfile.hashType));
  // Every signature fits into an element, and the witness pays for the signature.
  for (const { signatureBytes } of keyTypes) assert.ok(signatureBytes <= limits.initialElementBytes);
  assert.ok(key.signatureBytes + walletProfile.scriptBytes >= key.cost);
  // The payments of the fixtures, which the node mines, use the profile.
  const { keyType, publicKey, spends } = JSON.parse(read('fixtures/spends.json'));
  assert.deepEqual([keyType, publicKey.length / 2], [Number(walletProfile.keyType), key.publicKeyBytes]);
  const script = `${walletProfile.scriptPrefix}${publicKey}${walletProfile.scriptSuffix}`;
  const sized = (bytes, hex) => `${bytesToHex(compactSize(bytes))}${hex}`;
  // The output holds the hash of the one leaf.
  const leaf = taggedHash(SOURCES_JSON.merkle.leafTag, hexToBytes(walletProfile.controlBlock + sized(walletProfile.scriptBytes, script)));
  const payment = spends.find(({ inputs }) => inputs === 1);
  assert.equal(payment.prevouts[0].scriptPubKey, output.scriptPubKeyPrefix + bytesToHex(leaf));
  // The signed transaction ends with the witness, whose elements are those of the profile and no annex, and the lock time.
  const elements = {
    signature: sized(key.signatureBytes, `[0-9a-f]{${2 * key.signatureBytes - 2}}${walletProfile.hashType.slice(2)}`),
    script: sized(walletProfile.scriptBytes, script),
    controlBlock: sized(1, walletProfile.controlBlock),
  };
  const witness = walletProfile.witness.map((name) => elements[name]).join('');
  assert.match(payment.signedTx, new RegExp(`${sized(walletProfile.witness.length, witness)}[0-9a-f]{8}$`));
  assert.equal(walletProfile.annex, 'none');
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

  const genesis = inPatch(' *genesis = CreateGenesisBlock\\((\\d+), (\\d+), 0x([0-9a-f]{8}), (\\d+), (\\d+) \\* COIN\\);');
  const { version, bits, nonce, merkleRoot } = GENESIS_HEADER;
  assert.deepEqual(genesis, [GENESIS_TIME, nonce, bits, version, INITIAL_SUBSIDY].map(String));
  assert.equal(inPatch(' *assert\\(genesis\\.hashMerkleRoot == uint256\\{"([0-9a-f]{64})"\\}\\);')[0], merkleRoot);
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

test('the node patch enforces what lib/ says: output, SHRINCS sizes and context, hash types, message, budget', () => {
  assert.equal(Number(inPatch('inline constexpr size_t P2MR_PROGRAM_SIZE\\{(\\d+)\\};')[0]), OUTPUT.programBytes);
  assert.equal(Number(inPatch('inline constexpr size_t P2MR_NODE_SIZE\\{(\\d+)\\};')[0]), PATH_HASH_BYTES);
  assert.equal(
    Number(inPatch(' {4}\\} else if \\(witversion == (\\d+) && program\\.size\\(\\) == waystone::P2MR_PROGRAM_SIZE')[0]),
    OUTPUT.witnessVersion,
  );

  // The tree: the hashes with the tags that Bitcoin Core has already, which are lines of context in the patch.
  for (const [name, tag] of [['TAPLEAF', MERKLE.leafTag], ['TAPBRANCH', MERKLE.branchTag]]) {
    assert.ok(PATCH.includes(`\n const HashWriter HASHER_${name}{TaggedHash("${tag}")};\n`), tag);
  }
  inPatch(' {8}const uint256 tapleaf_hash\\{ComputeTapleafHash\\(leaf_version, script\\)\\};');
  inPatch(' {12}k = ComputeTapbranchHash\\(k, merkle_path\\.subspan\\(i, waystone::P2MR_NODE_SIZE\\)\\);');
  // The control block: the leaf version in front of the path.
  inPatch(' {8}const uint8_t leaf_version\\{control\\[0\\]\\}; // the whole byte');
  assert.equal(Number(inPatch(' {8}const auto merkle_path\\{std::span\\{control\\}\\.subspan\\((\\d+)\\)\\};')[0]), LEAF_VERSION_BYTES);
  // The witness from its end: an annex, if there is one, the control block, the script; the script gets the rest.
  const ends = ['HasP2MRAnnex(stack)', 'valtype& control = SpanPopBack(stack)', 'valtype& script = SpanPopBack(stack)'];
  const spend = PATCH.slice(PATCH.indexOf('witversion == 2 && program.size()'));
  const order = ends.map((step) => spend.indexOf(step));
  assert.ok(order.every((at, i) => at > (order[i - 1] ?? 0)), `order ${order}`);
  assert.deepEqual(WALLET_PROFILE.witness.slice(-2), ['script', 'controlBlock']);
  // No height decides about the rules: they hold for every block of the chain.
  assert.equal(RULES_FROM_HEIGHT, 0);
  inPatch(' {4}if \\(consensusparams\\.waystone_rules_version != 0\\) \\{\\n\\+ {8}flags \\|= SCRIPT_VERIFY_WAYSTONE_EXPERIMENTAL;');

  // The sizes in the header of the SHRINCS library, which the node compiles.
  const size = (name) => Number(inPatch(`#define SHRINCS_${name} +(\\d+)`)[0]);
  assert.equal(size('SL_SIG_BYTES'), STATELESS_SHRINCS_BYTES);
  assert.deepEqual({ min: size('SF_SIG_BYTES_MIN'), max: size('SF_SIG_BYTES_MAX') }, { ...STATEFUL_SHRINCS_BYTES });
  assert.equal(size('PUBKEY_BYTES'), COMPONENTS.find(({ name }) => name === 'SHRINCS').keyBytes);
  const [length, characters] = inPatch(' {4}static constexpr unsigned char CTX\\[(\\d+)\\]\\{([^}]+)\\};');
  assert.equal(characters.replace(/[', ]/g, ''), SHRINCS_CONTEXT);
  assert.equal(Number(length), SHRINCS_CONTEXT.length);

  const [a, b, c, d] = inPatch(
    ' {4}if \\(!\\(\\(hash_type >= (0x..) && hash_type <= (0x..)\\) \\|\\| \\(hash_type >= (0x..) && hash_type <= (0x..)\\)\\)\\) return false;',
  ).map(Number);
  assert.deepEqual(
    HASH_TYPES.map(Number),
    Array.from({ length: 256 }, (_, type) => type).filter((type) => (type >= a && type <= b) || (type >= c && type <= d)),
  );

  assert.equal(Number(inPatch(' {4}static constexpr uint8_t EPOCH = (\\d+);')[0]), Number(SIGNATURE_MESSAGE.epoch));
  assert.equal(inPatch('static const HashWriter HASHER_TAPLEAFPATH\\{TaggedHash\\("(\\w+)"\\)\\};')[0], SIGNATURE_MESSAGE.leafPathTag);
  assert.equal(inPatch('static const HashWriter HASHER_TAPCOMBINE\\{TaggedHash\\("(\\w+)"\\)\\};')[0], SIGNATURE_MESSAGE.combineTag);
  // The tag of the message is the one Bitcoin Core has already: a line of context in the patch.
  assert.ok(PATCH.includes(`HASHER_TAPSIGHASH{TaggedHash("${SIGNATURE_MESSAGE.tag}")}`));
  inPatch(' {4}HashWriter ss\\{HASHER_TAPSIGHASH\\};');

  // The budget starts at the serialized witness, with nothing added; an unknown key type returns before any cost.
  const [added = '0'] = inPatch(' {8}execdata\\.m_validation_weight_left = ::GetSerializeSize\\(witness\\.stack\\)(?: \\+ (\\w+))?;');
  assert.equal(Number(added), BUDGET.added);
  const checksig = /^\+static bool EvalChecksigWayscript[\s\S]*?^\+\}$/m.exec(PATCH)[0];
  assert.ok(checksig.indexOf('return true; // An unknown key type costs nothing') < checksig.indexOf('m_validation_weight_left -= cost'));
  assert.equal(BUDGET.unknownKeyTypeCost, 0);
  // The limit of a push is Bitcoin Core's own; the patch names it in the text of an error.
  assert.equal(Number(inPatch(' {12}return "Opcode reads or copies an element larger than (\\d+) bytes in Wayscript";')[0]), MAX_PUSH_BYTES);
});

test('the SHRINCS library, Bitcoin Core and the producer are the ones that ../sources.json names', () => {
  const { node, production } = SOURCES_JSON;
  const readme = read('regtest-node/README.md');
  const [, short] = /`21Fruits\/shrincs-c@([0-9a-f]{7,40})`/.exec(readme);
  assert.ok(node.shrincsCommit.startsWith(short), short);
  assert.ok(readme.includes(`| \`bitcoin-${node.coreVersion}.tar.gz\` | \`${node.coreSha256}\` |`));
  // The hashes of its files in that README are those of the files in the patch.
  for (const name of ['LICENSE', 'sha256.c', 'sha256.h', 'shrincs.c', 'shrincs.h']) {
    const path = `src/waystone/shrincs/${name}`;
    const [, lines, body] = new RegExp(`^\\+\\+\\+ b/${path.replaceAll('.', '\\.')}\\n@@ -0,0 \\+1,(\\d+) @@\\n((?:\\+.*\\n)+)`, 'm').exec(PATCH);
    const content = body.replace(/^\+/gm, '');
    assert.equal(content.split('\n').length - 1, Number(lines), path);
    const hash = createHash('sha256').update(content).digest('hex');
    assert.ok(readme.includes(`| \`${path}\` | \`${hash}\` |`), `${path}: ${hash}`);
  }
  assert.match(read('site/run-site.sh'), new RegExp(`^BLOCK_INTERVAL_S="\\$\\{WAYSTONE_BLOCK_INTERVAL_S:-${production.defaultBlockIntervalSeconds}\\}"$`, 'm'));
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

// The generator of the SHRINCS vectors takes minutes, so only ../regtest-node/run.sh counts those.
test('the generator of more secp521r1 vectors makes as many as the recorded run checked', (t) => {
  if (spawnSync('python3', ['--version']).status !== 0) {
    t.skip('python3 is not installed');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'waystone-vectors-'));
  const [points, schnorr] = ['points.csv', 'schnorr.csv'].map((name) => join(dir, name));
  const script = fileURLToPath(at('regtest-node/reference/secp521r1_vectors.py'));
  const made = spawnSync('python3', [script, points, schnorr], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
  });
  assert.equal(made.status, 0, made.stderr);
  const rows = (path) => readFileSync(path, 'utf8').trim().split('\n').length - 1;
  assert.equal(rows(points), VERIFICATION.secp521r1MoreEncodings.total);
  assert.equal(rows(schnorr), VERIFICATION.secp521r1MoreSignatures.total);
  rmSync(dir, { recursive: true });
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

test('/standard/ says that it is the definition, where its machine-readable form is, and how a copy is pinned', () => {
  const commit = 'a'.repeat(40);
  const release = renderSite({ ...values, sourceRef: commit });
  onEveryPage((html, text, path) => {
    for (const words of [
      'waystoneinfo/waystone.info alone defines the standard of this network',
      'Wallets, services and libraries follow it',
      'define no rule, version or chain parameter of their own',
      'this definition is right',
      'without network access',
      'are stable',
      DEFINITION.data,
      DEFINITION.build,
      `SHA-256 ${DEFINITION_SHA256}`,
    ]) {
      assert.ok(text.includes(words), `${path}: ${words}`);
    }
    for (const file of ['sources', 'build']) assert.ok(html.includes(`href="/standard/${file}.json"`), `${path}: ${file}`);
    assert.ok(text.includes('built from no named commit'), path);
    assert.ok(release[path].includes(`href="${SOURCES.repository.url}/blob/${commit}/${DEFINITION.file}"`), path);
  });
  // The links of the page lead to the stable addresses once the site is the public one.
  assert.equal(new URL('/standard/sources.json', DEFINITION.page).href, DEFINITION.data);
  assert.equal(new URL('/standard/build.json', DEFINITION.page).href, DEFINITION.build);
  const build = { formatVersion: 1, data: DEFINITION.data, sha256: DEFINITION_SHA256, repository: SOURCES.repository.name, file: 'harness/sources.json' };
  assert.deepEqual(JSON.parse(files['standard/build.json']), { ...build, commit: null });
  assert.deepEqual(JSON.parse(release['standard/build.json']), { ...build, commit });
});

test('the site serves ../sources.json itself, as cacheable JSON at the stable address', () => {
  const script = read('site/run-site.sh');
  const render = /^render_site\(\) \{([\s\S]*?)^\}/m.exec(script)[1];
  assert.match(render, /DEFINITION_SHA256="\$\(sha256sum "\$\{HERE\}\/\.\.\/sources\.json" \| cut -d' ' -f1\)"/);
  // After the rendering, which makes the directory.
  assert.ok(render.indexOf('site_cmd render') < render.indexOf('cp "${HERE}/../sources.json" "${WWW}/standard/sources.json"'));
  for (const file of ['sources', 'build']) {
    const location = new RegExp(`^ {4}location = /standard/${file}\\.json \\{\\n([\\s\\S]*?)^ {4}\\}$`, 'm').exec(read('site/nginx.conf.in'));
    assert.ok(location, file);
    for (const line of [
      'root @WWW@;',
      'default_type application/json;',
      'add_header Cache-Control "public, max-age=300" always;',
      'add_header X-Content-Type-Options nosniff always;',
    ]) {
      assert.ok(location[1].includes(line), `${file}: ${line}`);
    }
  }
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
    for (const { type, publicKeyBytes, signatureBytes, cost } of KEY_TYPES) {
      assert.match(
        rules,
        new RegExp(`<td><code>${type}</code></td><td>[^<]+</td><td>${publicKeyBytes} bytes</td><td>${signatureBytes} bytes</td><td>${cost}</td>`),
        `${path}: ${type}`,
      );
    }
    assert.equal(rules.match(/<td><code>0x[0-9a-f]{2}<\/code><\/td>/g).length, KEY_TYPES.length, path);
    for (const value of [
      `<code>${LEAF_VERSION}</code>`,
      `length in bytes: ${LEAF_VERSION_BYTES}`,
      ...Object.values(MERKLE).map((tag) => `<code>${tag}</code>`),
      `0 to ${MAX_PATH_HASHES} hashes`,
      `${MAX_INITIAL_ELEMENT_BYTES} bytes`,
      ...COMPONENTS.filter(({ cost }) => cost).map(({ name, cost }) => `${cost} for ${name}`),
      `${STATELESS_SHRINCS_BYTES} when stateless`,
      `${STATEFUL_SHRINCS_BYTES.min} to ${STATEFUL_SHRINCS_BYTES.max} bytes`,
      `<code>${OUTPUT.scriptPubKeyPrefix}…</code>`,
      `<code>${OUTPUT.addressPrefix}</code>`,
      `<code>${ANNEX_PREFIX}</code>`,
      `more than ${MAX_PUSH_BYTES} bytes`,
      HASH_TYPES.map((type) => `<code>${type}</code>`).join(', '),
      ...[SHRINCS_CONTEXT, ...Object.values(SIGNATURE_MESSAGE)].map((value) => `<code>${value}</code>`),
    ]) {
      assert.ok(rules.includes(value), `${path}: ${value}`);
    }
    assert.match(textOf(own), /part of the definition but not of the drafts/, path);
    for (const value of [
      GENESIS_HASH,
      '2026-12-31',
      String(GENESIS_TIME),
      `<code>${MAGIC}</code>`,
      `${INITIAL_SUBSIDY} test coins`,
      `every ${HALVING_INTERVAL} blocks`,
      `<code>${GENESIS_HEADER.bits}</code>`,
      GENESIS_HEADER.merkleRoot,
      `after\n${COINBASE_MATURITY} blocks`,
      `<code>${RULES_OPTION}</code> the rules hold from block ${RULES_FROM_HEIGHT}.`,
      `the rules hold from block ${RULES_FROM_HEIGHT} of an own chain`,
      `that of ${POLICY.mempool}`,
      'the nodes relay\npayments to P2MR addresses and do not relay spends of P2MR outputs',
      'the nodes do not relay spends of P2MR outputs',
      'signature, script, control block, in this order; annex: none',
      'not a rule of the standard',
      `a block every ${BLOCK_INTERVAL_S}\nseconds`,
      BURN_ADDRESS,
      '<code>0x43</code> (secp256k1 + secp521r1 + SHRINCS), a public key of 147 bytes',
      '<code>4c93 &lt;public key&gt; ac</code>',
      '5973 bytes, cost 5958, hash type <code>0x01</code>',
      `always ${WALLET_PROFILE.shrincsSignatures} (${STATELESS_SHRINCS_BYTES} bytes)`,
      'Where this network differs from the drafts or narrows them',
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

test('/standard/: another interval of the producer is shown as a setting, not as the value of the definition', () => {
  const other = renderSite({ ...values, blockIntervalS: 7 });
  onEveryPage((html, text, path) => {
    const shown = textOf(other[path]);
    assert.ok(shown.includes(`Its default is a block every ${BLOCK_INTERVAL_S} seconds`), path);
    assert.ok(shown.includes('This page was built with the setting 7 '), path);
    assert.ok(other[path].includes('<a href="/status">Status</a> shows the running value'), path);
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
