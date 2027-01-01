// The static pages of waystone.info (everything but the explorer at /): rendered once by `run-site.sh up` into the
// web root of nginx. The values come from the run (site URL, app URL, patch hashes, block interval). The site has no
// faucet and no funding endpoint of any kind.
import { examples } from './examples.mjs';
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
  HRP,
  INITIAL_SUBSIDY,
  MAGIC,
  NETWORK_NAME,
  PEER_FLAGS,
  PINNED_ON,
  POLICY,
  PORTS,
  REQUIRED_BIPS,
  RULES_FROM_HEIGHT,
  RULES_OPTION,
  RULES_VERSION,
  SITE_NAME,
  SOURCES,
  VERIFICATION,
} from './network.mjs';
import { COINBASE_MATURITY } from './queue.mjs';
import {
  ANNEX_PREFIX,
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
} from './wayscript.mjs';

export function esc(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
}

/** Inverse of {@link esc}: the smoke test reads the examples back from the served page with it. */
export function unesc(value) {
  return value.replace(
    /&(amp|lt|gt|quot|#39);/g,
    (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name],
  );
}

const NAV = [
  ['/', 'Explorer'],
  ['/docs/', 'API'],
  ['/network/', 'Network'],
  ['/standard/', 'Standard'],
  ['/node/', 'Run a node'],
  ['/status', 'Status'],
];

function layout(v, { path, title, body, page = '' }) {
  const nav = NAV.map(
    ([href, label]) => `<a href="${href}"${href === path ? ' aria-current="page"' : ''}>${esc(label)}</a>`,
  ).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · ${SITE_NAME}</title>
<link rel="icon" href="/resources/waystone-icon.svg">
<link rel="stylesheet" href="/site-assets/site.css">
<script src="/site-assets/site.js" defer></script>
</head>
<body data-page="${esc(page)}">
<header class="top">
<a class="brand" href="/">${SITE_NAME}</a><span class="badge">Public test network · Test coins have no value</span>
<nav>${nav}<a class="external" href="${esc(v.appUrl)}" rel="noopener">DFX wallet ↗<small>separate DFX service</small></a></nav>
</header>
<main>
<h1>${esc(title)}</h1>
${body}
</main>
<footer>
<p>The ${NETWORK_NAME} is an experimental ${CHAIN} chain whose patched nodes enforce the published BIP drafts for
Waystone (P2MR), Wayscript, secp521r1 Schnorr signatures and SHRINCS. The drafts are not active on Bitcoin and may still
change. The coins have no value. It is not Bitcoin mainnet, and its rules are not Bitcoin consensus.</p>
<p>Built from open source: <a href="/licenses/">source code and licenses</a> (explorer: The Mempool Open Source
Project, AGPL-3.0, modified; electrs, MIT; Bitcoin Core, MIT, patched). Not affiliated with or endorsed by those
projects.</p>
</footer>
</body>
</html>
`;
}

const table = (rows) =>
  `<table>${rows.map(([key, value]) => `<tr><th>${esc(key)}</th><td>${value}</td></tr>`).join('')}</table>`;
const code = (text) => `<code>${esc(text)}</code>`;
const link = (url, text) => `<a href="${esc(url)}">${esc(text)}</a>`;
/** A table with a head row and more than two columns; it scrolls sideways on a narrow screen. Cells are HTML. */
const columns = (head, rows) =>
  `<div class="wide"><table><tr>${head.map((cell) => `<th>${esc(cell)}</th>`).join('')}</tr>${rows
    .map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`)
    .join('')}</table></div>`;
const pre = (text) => `<pre>${esc(text)}</pre>`;
const draftsTable = () =>
  table(
    Object.values(DRAFTS).map(({ title, commit, url }) => [title, `<a href="${esc(url)}">${esc(url)}</a> (${code(commit)})`]),
  );
const keyTypesTable = () =>
  `<table><tr><th>Key type</th><th>Signatures required</th><th>Public key</th><th>Signature</th><th>Cost</th></tr>${KEY_TYPES.map(
    (key) =>
      `<tr><td>${code(key.type)}</td><td>${esc(key.components)}</td><td>${key.publicKeyBytes} bytes</td><td>${
        key.signatureBytes
      } bytes</td><td>${key.cost}</td></tr>`,
  ).join('')}</table>`;

function docs(v) {
  const routes = [
    ['GET /api/blocks/tip/height, /api/blocks/tip/hash', 'tip of the chain'],
    ['GET /api/blocks[/:start_height]', 'the newest blocks'],
    ['GET /api/block/:hash, …/txids, …/txs[/:start_index], …/status, …/raw', 'one block'],
    ['GET /api/block-height/:height', 'hash of the block at a height'],
    ['GET /api/tx/:txid, …/status, …/hex, …/raw, …/outspends', 'one transaction'],
    [
      'POST /api/tx',
      'relay a raw transaction you signed yourself (hex in the body) to the node’s mempool; answers the txid. It only relays: it spends nothing but the inputs the transaction itself names and signs, and funds nobody',
    ],
    ['GET /api/address/:address, …/txs, …/txs/chain[/:last_seen_txid], …/txs/mempool, …/utxo', 'one address'],
    ['GET /api/scripthash/:hash/…', 'the same by script hash'],
    ['GET /api/mempool, /api/mempool/txids, /api/mempool/recent', 'the mempool'],
    ['GET /api/v1/…', 'the explorer backend (fees, mempool blocks, difficulty, …)'],
    ['WebSocket /api/v1/ws', 'live data: send {"action":"want","data":["blocks"]}'],
    ['GET /status.json', 'health and tip of every service'],
  ];
  const list = examples(v.siteUrl)
    .map(
      (example) => `<section class="example"><h3>${esc(example.title)}</h3>
<pre class="example" data-example-id="${esc(example.id)}" data-lang="${esc(example.lang)}" data-expect="${esc(
        example.expect,
      )}">${esc(example.code)}</pre></section>`,
    )
    .join('\n');
  return layout(v, {
    path: '/docs/',
    title: 'API',
    body: `<p>The public API of ${SITE_NAME} is the Esplora REST API of electrs under ${code('/api/')} and the API and
WebSocket of the explorer backend under ${code('/api/v1/')}. Base URL: ${code(v.siteUrl)}. There is no node RPC, no
mining, wallet or administration endpoint, no faucet, and no DFX service is behind this site.</p>
<h2>Test coins</h2>
<p>${SITE_NAME} gives no coins to anyone: there is no public faucet and no endpoint that mines, generates or pays.
The DFX wallet can distribute test coins to signed-in accounts under its own limits.
This explorer cannot create coins or access your wallet.</p>
<h2>Routes</h2>
${table(routes.map(([route, what]) => [route, esc(what)]))}
<p>Limits: 20 requests per second per client (burst 40), address histories at most 999 transactions per request
(${code('max_txs')}), request bodies at most 256 KiB, at most 10 WebSocket connections per client.</p>
<h2>Examples</h2>
<p>Each example runs as shown (shell: curl; JavaScript: Node.js 22 or later, as an ES module). The smoke test of the
site runs exactly these.</p>
${list}`,
  });
}

function network(v) {
  return layout(v, {
    path: '/network/',
    page: 'network',
    title: `The ${NETWORK_NAME}`,
    body: `${table([
      ['Name', esc(NETWORK_NAME)],
      ['Chain', `${esc(CHAIN)} (Bitcoin Core 31.3 with the Waystone patch)`],
      ['Genesis block', code(GENESIS_HASH)],
      [
        'Rules',
        `EXPERIMENTAL, not Bitcoin consensus: ${code(RULES_OPTION)} enforces the BIP drafts below (rules
version ${RULES_VERSION}). The network started again with its own genesis block; nothing of an earlier test network is
valid here`,
      ],
      [
        'Outputs',
        `P2MR, witness version 2: the 32-byte program is the root of a Merkle tree of scripts; there is no key path`,
      ],
      [
        'Leaf versions',
        `the whole first byte of the control block; ${code('0xc2')} is Wayscript. Every other one, also ${code('0xc0')},
is undefined: its script is not run and the spend succeeds after the Merkle proof, so nobody should send coins there`,
      ],
      [
        'DFX wallet',
        `one leaf ${code('4c 93 43 || secp256k1 (32) || secp521r1 (66) || SHRINCS (48) || ac')} with key type
${code('0x43')}, control block ${code('c2')}, witness ${code('[signature, script, c2]')}. The signature has 5973 bytes:
secp256k1 (64) || secp521r1 (131) || stateless SHRINCS (5777) || hash type ${code('01')} (SIGHASH_ALL)`,
      ],
      ['Message start (magic)', code(MAGIC)],
      ['P2P', `${code(`127.0.0.1:${PORTS.p2p}`)} (this machine only)`],
      ['Addresses', `${code(`${HRP}1…`)}; P2MR ${code(`${HRP}1z…`)}`],
      ['Block interval', `${esc(v.blockIntervalS)} s (a block producer mines to a burn address)`],
      ['Test coins', 'none from this site: no faucet, no mining or wallet endpoint (see the API page)'],
      ['Burn address', code(BURN_ADDRESS)],
      ['Coinbase maturity / halving', `100 blocks / every ${HALVING_INTERVAL} blocks`],
      [
        'Mempool policy',
        `Bitcoin Core 31.3 policy, unchanged by the patch: payments to P2MR addresses are standard and relayed
through ${code('POST /api/tx')}; spends of P2MR outputs are non-standard (Core treats witness version 2 inputs as
reserved for upgrades), so the mempool refuses them and only a block that includes them directly confirms them`,
      ],
      ['Tip', '<span data-live="tip">…</span>'],
      ['Status', '<span data-live="ok">…</span> (<a href="/status">details</a>)'],
    ])}
<h2>BIP drafts</h2>
<p>The node enforces exactly these versions of the drafts. None of them is active on any Bitcoin network. What they
define, and what this network decided itself: <a href="/standard/">the standard of this network</a>.</p>
${draftsTable()}
<h2>Key types of Wayscript</h2>
<p>The first byte of a public key names the signature schemes; all of them have to sign. The sizes include the key type
byte and the hash type byte and count a stateless SHRINCS signature (a stateful one is shorter). The cost is what one
signature takes from the budget of its input, which is the size of the witness. Any other first byte is
an unknown key type: every non-empty signature succeeds.</p>
${keyTypesTable()}
<p>Key type ${code('0x01')} (secp256k1 alone) is valid, but the drafts recommend that every spending path requires at
least one secp521r1 or SHRINCS signature.</p>`,
  });
}

/** The commit of the site build, when WAYSTONE_SOURCE_REF names one. */
const sourceCommit = (v) => (/^[0-9a-f]{40}$/.test(v.sourceRef) ? v.sourceRef : null);

/** What stands beside the served ../sources.json, because no file can hold its own hash or the commit that contains it. */
const definitionBuild = (v) =>
  `${JSON.stringify(
    {
      formatVersion: DEFINITION_FORMAT,
      data: DEFINITION.data,
      sha256: v.definitionSha256,
      repository: DEFINITION.repository,
      file: DEFINITION.file,
      commit: sourceCommit(v),
    },
    null,
    2,
  )}\n`;

/** The definition of the standard: the texts, their commits, the rules, and what is the network's own. Values from lib/. */
function standard(v) {
  const { core, shrincs, repository } = SOURCES;
  const { waystone, wayscript, secp521r1_schnorr: secp521r1 } = DRAFTS;
  const patchFile = `waystone-experimental-v${core.version}.patch`;
  const inFile = (commit, path) => `${repository.url}/blob/${commit}/${path}`;
  const passed = ({ passed, total }) => `${passed} of ${total}`;
  const run = VERIFICATION;
  const [secp256k1Part, secp521r1Part, shrincsPart] = COMPONENTS;
  const walletKey = KEY_TYPES.find(({ type }) => type === WALLET_PROFILE.keyType);
  const commit = sourceCommit(v);

  const texts = Object.entries(DRAFTS).map(([name, draft]) => [
    `${esc(draft.title)}<br>${code(name)}`,
    draft.bip === '?'
      ? `none assigned (header: ${code(`BIP: ${draft.bip}`)}, ${code(`Assigned: ${draft.assigned}`)})`
      : `BIP ${esc(draft.bip)} (assigned ${esc(draft.assigned)})`,
    esc(draft.status),
    link(draft.pullRequestUrl, `${draft.repository} pull request ${draft.pullRequest}`),
    link(draft.url, draft.commit),
    `<time>${esc(PINNED_ON)}</time>`,
  ]);
  const requiredBips = REQUIRED_BIPS.map((bip) => [
    `BIP ${esc(bip.bip)}`,
    esc(bip.title),
    esc(bip.status),
    esc(
      Object.values(DRAFTS)
        .filter(({ requires }) => requires.includes(bip.bip))
        .map(({ title }) => title)
        .join(', '),
    ),
    link(bip.url, `${bip.repository}, ${bip.file}`),
  ]);

  const rules = [
    [
      'Output and address',
      `Witness version ${OUTPUT.witnessVersion} with a ${OUTPUT.programBytes}-byte program (${code('OP_2 <32 bytes>')}, in
hex ${code(`${OUTPUT.scriptPubKeyPrefix}…`)}). The program is the Merkle root of a tree of scripts; there is no key path. The
address is ${OUTPUT.addressEncoding} with the prefix ${code(HRP)}, so it starts with ${code(OUTPUT.addressPrefix)}. An output that only looks similar
(wrapped in P2SH, or with a program of another length) is not P2MR and gets no protection from these rules.`,
      [
        [waystone, 'specification', 'Waystone, Specification'],
        [waystone, 'constructing-and-spending-p2mr-outputs', 'Constructing and Spending'],
      ],
    ],
    [
      'Control block',
      `The leaf version (length in bytes: ${LEAF_VERSION_BYTES}), then 0 to ${MAX_PATH_HASHES} hashes of ${PATH_HASH_BYTES} bytes: the path from the
script to the Merkle root. The hash of a leaf, made from its leaf version and script, has the tag ${code(MERKLE.leafTag)};
the hash of two nodes, the smaller one first, has the tag ${code(MERKLE.branchTag)}.
The witness ends with the script and the control block, behind them only an optional annex (first
byte ${code(ANNEX_PREFIX)}).`,
      [[waystone, 'specification', 'Waystone, Specification']],
    ],
    [
      'Leaf versions',
      `The whole first byte of the control block is the leaf version. Only ${code(LEAF_VERSION)} has rules: its script runs
as Wayscript. Every other leaf version, also ${code('0xc0')}, is undefined: once the Merkle path is right, the spend
succeeds without running the script.`,
      [
        [waystone, 'specification', 'Waystone, Specification'],
        [wayscript, 'scope', 'Wayscript, Scope'],
      ],
    ],
    [
      'Script rules',
      `The rules of BIP 342 with the changes of the draft. An element of the initial stack may have up to
${MAX_INITIAL_ELEMENT_BYTES} bytes, so that a SHRINCS signature fits. An element of more than ${MAX_PUSH_BYTES} bytes can only be moved,
dropped, measured with ${code('OP_SIZE')} or used by a signature opcode; an opcode that reads or copies it fails. A push
in the script stays limited to ${MAX_PUSH_BYTES} bytes.`,
      [[wayscript, 'script-execution', 'Wayscript, Script Execution']],
    ],
    [
      'Key types',
      `The first byte of a public key says which signature schemes sign, and all of them have to: ${COMPONENTS.map(
        ({ bit, name }) => `${code(`0x${bit.toString(16).padStart(2, '0')}`)} for ${name}`,
      ).join(', ')}, added up. That gives the ${KEY_TYPES.length} key types in the table below. The keys, and the signatures,
follow in this order.`,
      [[wayscript, 'key-types', 'Wayscript, Key Types']],
    ],
    [
      'Unknown key types',
      `With any other first byte a signature check succeeds for every signature that is not empty, and costs nothing. An
empty public key fails the script. So does a defined key type with a key of the wrong length, unless the signature is
empty.`,
      [[wayscript, 'key-types', 'Wayscript, Key Types']],
    ],
    [
      'Signatures',
      `The component signatures in the order of the keys, then one byte for the hash type, which is always there:
${HASH_TYPES.map(code).join(', ')}. The first scheme signs the signature message; each
later one signs a hash of the message before it and of the signature before it (tag ${code(SIGNATURE_MESSAGE.combineTag)}).
SHRINCS gets the context ${code(SHRINCS_CONTEXT)}; its signature is stateless (${STATELESS_SHRINCS_BYTES} bytes) or stateful
(${STATEFUL_SHRINCS_BYTES.min} to ${STATEFUL_SHRINCS_BYTES.max} bytes). An empty signature is a failed check; one that is not
empty and not valid fails the script.`,
      [
        [wayscript, 'script-execution', 'Wayscript, Script Execution'],
        [secp521r1, 'verification', 'secp521r1 Schnorr, Verification'],
        [DRAFTS.shrincs, 'shrincs_verify', 'SHRINCS, shrincs_verify'],
      ],
    ],
    [
      'Signature message',
      `Hashed with the tag ${code(SIGNATURE_MESSAGE.tag)} as in BIP 341 and 342, but with epoch ${code(SIGNATURE_MESSAGE.epoch)}
and with other data: it covers the annexes of all P2MR inputs (with ${code('ANYONECANPAY')} only that of the input itself),
the leaf with its path in the tree (tag ${code(SIGNATURE_MESSAGE.leafPathTag)}), and the whole public key with its first byte.`,
      [[wayscript, 'signature-message', 'Wayscript, Signature Message']],
    ],
    [
      'Signature budget',
      `Every input may spend as much as the bytes of its serialized witness, without the 50 that BIP 342 adds. A signature
that is not empty costs ${secp256k1Part.cost} for ${secp256k1Part.name}, ${secp521r1Part.cost} for ${secp521r1Part.name} and
the size of its signature for ${shrincsPart.name} (${STATELESS_SHRINCS_BYTES} when stateless), added up for a key type with
several.`,
      [[wayscript, 'script-execution', 'Wayscript, Script Execution']],
    ],
  ];

  const relay = (yes) => (yes ? 'relay' : 'do not relay');
  const own = [
    [
      'Base chain',
      `${esc(CHAIN)} of Bitcoin Core ${esc(core.version)}, with its proof of work and addresses (${code(HRP)})`,
    ],
    [
      'Genesis block',
      `${code(GENESIS_HASH)}, time ${esc(new Date(GENESIS_TIME * 1000).toISOString().slice(0, 10))} (${GENESIS_TIME}),
version ${GENESIS_HEADER.version}, bits ${code(GENESIS_HEADER.bits)}, nonce ${GENESIS_HEADER.nonce}, Merkle root
${code(GENESIS_HEADER.merkleRoot)} (the genesis coinbase of Bitcoin Core, unchanged)`,
    ],
    ['Message start', code(MAGIC)],
    [
      'Subsidy',
      `${INITIAL_SUBSIDY} test coins for each block, halved every ${HALVING_INTERVAL} blocks; a coinbase can be spent after
${COINBASE_MATURITY} blocks`,
    ],
    [
      'Ports',
      `not part of the definition: the network publishes no P2P address, and a node may use any port. This site’s own node
listens only on its own machine`,
    ],
    [
      'Rules version',
      `${RULES_VERSION}: the network’s own count of its rule sets. No draft has such a number`,
    ],
    [
      'Activation',
      `none: with ${code(RULES_OPTION)} the rules hold from block ${RULES_FROM_HEIGHT}. The Waystone draft leaves the
way of ${link(`${waystone.url}#deployment`, 'deployment')} open, and this network proposes none`,
    ],
    [
      'Mempool policy',
      `that of ${esc(POLICY.mempool)}, because the drafts define none: the nodes ${relay(POLICY.relaysPaymentsToP2mr)}
payments to P2MR addresses and ${relay(POLICY.relaysSpendsOfP2mr)} spends of P2MR outputs`,
    ],
    [
      'Block production',
      `not a rule of the standard: how one producer of this site works. Its default is a block every ${BLOCK_INTERVAL_S}
seconds, and the operator may set another interval. This page was built with the setting ${esc(v.blockIntervalS)} (0 stops the
producer); ${link('/status', 'Status')} shows the running value. Its coins go to ${code(BURN_ADDRESS)}, an address that nobody
can spend from. It takes spends of P2MR outputs only from a private queue, so there is no public way
to hand one in`,
    ],
    [
      'Libraries in the node',
      `${link(shrincs.url, shrincs.name)} at commit ${code(shrincs.commit)}, unmodified, for SHRINCS, and OpenSSL 3 for the
arithmetic of secp521r1. If OpenSSL fails internally the node ends, so that it never takes that for an invalid signature`,
    ],
  ];

  const witness = { signature: 'signature', script: 'script', controlBlock: 'control block' };
  const earlierRules = link(inFile(EARLIER_RULES_COMMIT, 'harness/regtest-node/README.md'), 'their description');
  return layout(v, {
    path: '/standard/',
    title: 'The standard of this network',
    body: `<p><strong>These are drafts, not active Bitcoin consensus.</strong> The ${NETWORK_NAME} enforces the texts below
at exactly the commits below, and no other version of them. No Bitcoin network has activated them, and each may still
change. The three texts from ${esc(waystone.repository)} have no BIP number yet. This is an own test network, and its coins
have no value. This page speaks neither for the authors of the texts nor for the BIP editors: that a text is implemented
here does not mean that they endorse this network.</p>
<h2>This page is the definition</h2>
<p>The repository ${link(repository.url, repository.name)} alone defines the standard of this network: the texts and their
commits, the rules version, the chain parameters, the wallet profile, and every difference from the texts. This page is that
definition. Wallets, services and libraries follow it, those of DFX included, and define no rule, version or chain parameter
of their own. Where one of them differs from this definition, this definition is right. For the rules of a draft it refers to
the text at the pinned commit, which decides over the summary here.</p>
<h3>Machine-readable form</h3>
${table([
  ['Stable address', `${link('/standard/sources.json', DEFINITION.data)} (JSON)`],
  ['File in the repository', code(DEFINITION.file)],
  [
    'This build',
    `SHA-256 ${code(v.definitionSha256)}, ${
      commit
        ? `commit ${link(`${repository.url}/blob/${commit}/${DEFINITION.file}`, commit)}`
        : 'built from no named commit'
    }; also in ${link('/standard/build.json', DEFINITION.build)}`,
  ],
])}
<p>The addresses of this page and of these two files are stable. The content changes when the definition does. The file is the
one in the repository, byte for byte; it cannot hold its own SHA-256 or the commit that contains it, so these stand beside it.
${code('formatVersion')} is ${DEFINITION_FORMAT}; it grows when a field goes away or changes its meaning, not when one is added.</p>
<p>A follower keeps a copy of the file and names two things with it: the commit of ${esc(repository.name)} it was taken from and
its SHA-256. Its tests compare its own values with that copy, without network access. A newer definition counts for it once it
takes a newer copy.</p>
<h2>Texts implemented</h2>
${columns(['Text, name in the node', 'Number', 'Status', 'Source', 'Text at the pinned commit', 'Pinned on'], texts)}
<p>Number, status and date of assignment are what the header of each text says at its commit.</p>
<h3>Existing BIPs they build on</h3>
<p>The ${code('Requires')} lines of the drafts name these BIPs. The node has them from Bitcoin Core ${esc(core.version)}; the
drafts change some of their rules for P2MR outputs only.</p>
${columns(['Number', 'Title', 'Status', 'Required by', 'Text'], requiredBips)}
<h2>What is implemented</h2>
<p>A summary; the pinned text decides.</p>
${table(
  rules.map(([topic, text, sections]) => [
    topic,
    `${text}<br>${sections.map(([draft, anchor, label]) => link(`${draft.url}#${anchor}`, label)).join(' · ')}`,
  ]),
)}
<h3>The ${KEY_TYPES.length} key types</h3>
<p>The sizes include the key type byte and the hash type byte. Size and cost count a stateless SHRINCS signature; a stateful one
makes both smaller by the same number of bytes.</p>
${keyTypesTable()}
<h2>What this network decided itself</h2>
<p>The following is part of the definition but not of the drafts. It holds for this test network only, and another network with
the same drafts could choose differently.</p>
${table(own)}
<h3>Wallet profile</h3>
<p>The drafts leave a wallet many choices. Wallets of this network make these. The profile is a use within the rules: a node does
not require it and accepts all ${KEY_TYPES.length} key types, any tree and stateful SHRINCS signatures as well.</p>
${table([
  ['Key type', `${code(walletKey.type)} (${esc(walletKey.components)}), a public key of ${walletKey.publicKeyBytes} bytes`],
  ['Tree', `one leaf, so the control block is the single byte ${code(WALLET_PROFILE.controlBlock)}`],
  [
    'Script',
    `${code(`${WALLET_PROFILE.scriptPrefix} <public key> ${WALLET_PROFILE.scriptSuffix}`)}: a push of the public key and
${code('OP_CHECKSIG')}, ${WALLET_PROFILE.scriptBytes} bytes`,
  ],
  [
    'Signature',
    `${walletKey.signatureBytes} bytes, cost ${walletKey.cost}, hash type ${code(WALLET_PROFILE.hashType)}
(${code('SIGHASH_ALL')}), the SHRINCS part always ${esc(WALLET_PROFILE.shrincsSignatures)} (${STATELESS_SHRINCS_BYTES} bytes): a
stateful one needs a counter that must never be used twice`,
  ],
  [
    'Witness',
    `${WALLET_PROFILE.witness.map((name) => witness[name]).join(', ')}, in this order; annex: ${esc(WALLET_PROFILE.annex)}`,
  ],
])}
<h3>Where this network differs from the drafts or narrows them</h3>
<p>There is no known deviation from the consensus rules of the pinned texts. Everything else that differs is in this list:</p>
<ul>
<li>Activation: the drafts are written as a soft fork for Bitcoin; here the rules hold from block ${RULES_FROM_HEIGHT} of an own chain.</li>
<li>Mempool: the nodes ${relay(POLICY.relaysSpendsOfP2mr)} spends of P2MR outputs. In a block a spend that follows the rules is
valid.</li>
<li>Blocks: one producer makes them, and it takes such spends only from its private queue.</li>
<li>Wallets: of the ${KEY_TYPES.length} key types, trees of any depth and two kinds of SHRINCS signatures, the wallet profile uses
one of each.</li>
<li>Key type ${code(KEY_TYPES[0].type)}: the drafts advise against a spending path with secp256k1 alone. The nodes accept it, as
the drafts’ rules demand; the wallet profile does not use it.</li>
<li>Making keys and signatures: the node only verifies. The patch holds code for it, for secp521r1 because the tool that checks
the test vectors needs it and for SHRINCS as a part of the unmodified library, but the node calls none of it.</li>
<li>Verifying signatures in batches is optional; the node checks each one alone, with the same result.</li>
</ul>
<h2>How to verify it</h2>
${table([
  ['Bitcoin Core', `${esc(core.version)}, ${link(core.url, core.url)}, SHA-256 ${code(core.sha256)}`],
  ['Node patch', `${link(`/node/${patchFile}`, patchFile)}, SHA-256 ${code(v.corePatchSha256)}`],
  ['Build and start', `<a href="/node/">Run a node</a>`],
])}
<p>Then ask the node with ${code('getblockchaininfo')}. A node of this network answers:</p>
${pre(
  `"waystone_rules_version": ${RULES_VERSION},
"waystone_drafts": ${JSON.stringify(
    Object.fromEntries(Object.entries(DRAFTS).map(([name, { commit }]) => [name, commit])),
    null,
    2,
  )}`,
)}
<h3>Test vectors and results</h3>
<p>Only the secp521r1 draft publishes test vectors at its pinned commit. The Waystone and Wayscript drafts and
BIP 363 have none there yet, so this project made its own. The recorded run, on ${esc(run.platform)}, is in
${link(run.record, `pull request ${run.record.split('/').at(-1)} of ${repository.name}`)}, at commit ${link(`${repository.url}/tree/${run.commit}`, run.commit)}
with the node patch of SHA-256 ${code(run.patchSha256)}:</p>
${columns(
  ['Checked', 'Source', 'As expected'],
  [
    [
      'secp521r1 signatures',
      `published with the draft (${link(inFile(run.commit, 'harness/regtest-node/reference/drafts/test-vectors.csv'), 'test-vectors.csv')})`,
      passed(run.secp521r1Signatures),
    ],
    [
      'secp521r1 points',
      `published with the draft (${link(inFile(run.commit, 'harness/regtest-node/reference/drafts/point-test-vectors.csv'), 'point-test-vectors.csv')})`,
      passed(run.secp521r1Points),
    ],
    [
      'more secp521r1 signatures and encodings',
      'made with the reference code of the draft',
      `${passed(run.secp521r1MoreSignatures)}, ${passed(run.secp521r1MoreEncodings)}`,
    ],
    ['SHRINCS signatures', 'made with the reference code of BIP 363', passed(run.shrincs)],
    [
      'whole transactions, rules on',
      `own cases (${link(inFile(run.commit, 'harness/fixtures/wayscript-cases.json'), 'wayscript-cases.json')})`,
      `${passed(run.transactionsRulesOn)}: ${run.transactionsRulesOn.valid} mined, ${run.transactionsRulesOn.refused} refused, each for the expected reason`,
    ],
    [
      'the same transactions, rules off',
      'own cases',
      `${passed(run.transactionsRulesOff)}: all valid, because without the rules P2MR outputs are open to anyone`,
    ],
  ],
)}
<p>These are results of the project itself, not of an independent review.</p>
<h2>Relation to BIP ${esc(COMPARED_BIP.bip)}</h2>
<p>${link(COMPARED_BIP.url, `BIP ${COMPARED_BIP.bip}, ${COMPARED_BIP.title}`)} (status ${esc(COMPARED_BIP.status)}, version
${esc(COMPARED_BIP.version)}, read at commit ${code(COMPARED_BIP.commit)}) is a separate draft by other authors. This network
does not implement it. The Waystone draft has the line ${code(`Replaces: ${waystone.replaces}`)} in its header. Both put a
32-byte Merkle root into an output of witness version 2 and have no key path, so their outputs and addresses look the same;
the rules for spending differ:</p>
<ul>
<li>Leaf version: BIP ${esc(COMPARED_BIP.bip)} takes the first byte of the control block without its last bit, which must be 1
(${link(`${COMPARED_BIP.url}#script-validation`, 'Script Validation')}). Waystone takes the whole byte
(${link(`${waystone.url}#specification`, 'Specification')}).</li>
<li>Scripts: BIP ${esc(COMPARED_BIP.bip)} runs leaf version ${code('0xc0')} with the rules of BIP 342. For Waystone
${code('0xc0')} is undefined, and ${code(LEAF_VERSION)} runs Wayscript.</li>
<li>Signatures: BIP ${esc(COMPARED_BIP.bip)} adds no signature scheme and uses the signature message of BIP 342
(${link(`${COMPARED_BIP.url}#common-signature-message-construction`, 'Common Signature Message')}). Wayscript adds secp521r1
and SHRINCS and has a signature message of its own
(${link(`${wayscript.url}#signature-message`, 'Signature Message')}).</li>
</ul>
<h2>When a draft changes</h2>
<p>The network stays on the pinned commits. A newer version of a draft counts here only once this page announces a new rules
version with new commits. Until then a wallet or a node has to follow the commits above, not the newest text.</p>
${columns(
  ['Rules', 'What they were'],
  [
    [
      `Version ${RULES_VERSION} (current)`,
      `the drafts above, pinned on ${esc(PINNED_ON)}, on a new chain with its own genesis block`,
    ],
    [
      'DFX test network v2',
      `own test rules from before the drafts (${earlierRules}): one more key type, with secp256k1, secp521r1 and SHRINCS
together, on the chain of the first rules. Nothing of that chain is valid here`,
    ],
    [
      'First test rules',
      `own test rules from before the drafts (${earlierRules}): two key types, secp521r1 alone and with secp256k1, on the
genesis block of standard ${esc(CHAIN)}`,
    ],
  ],
)}`,
  });
}

function node(v) {
  const s = SOURCES.core;
  const own = [`-datadir=$HOME/.waystone-v${RULES_VERSION}`, `-rpcport=${PORTS.peerRpc}`];
  const flags = [...PEER_FLAGS, ...own].join(' \\\n  ');
  const cli = `build/bin/bitcoin-cli -${CHAIN} ${own.join(' ')}`;
  return layout(v, {
    path: '/node/',
    title: 'Run a compatible node',
    body: `<p>A node of the ${NETWORK_NAME} is Bitcoin Core ${esc(s.version)} from the release tarball with the Waystone
patch. The network publishes no P2P address, so a node joins only on the machine of the main node; anywhere else the same
binary starts a chain of its own with the same genesis block and rules.</p>
${table([
  ['Tarball', `<a href="${esc(s.url)}">${esc(s.url)}</a>`],
  ['Tarball SHA-256', code(s.sha256)],
  [
    'Patch',
    `<a href="/node/waystone-experimental-v${esc(s.version)}.patch">waystone-experimental-v${esc(s.version)}.patch</a> (${code(s.patch)})`,
  ],
  ['Patch SHA-256', code(v.corePatchSha256)],
])}
<h2>Rules</h2>
<p>The patch enforces these drafts, each at the commit in its link (see <a href="/network/">Network</a>, and
<a href="/standard/">Standard</a> for the rules one by one):</p>
${draftsTable()}
<h2>Build</h2>
${pre(`curl -fsSLO ${s.url}
echo "${s.sha256}  bitcoin-${s.version}.tar.gz" | sha256sum -c -
curl -fsSLO ${v.siteUrl}node/waystone-experimental-v${s.version}.patch
echo "${v.corePatchSha256}  waystone-experimental-v${s.version}.patch" | sha256sum -c -
tar xzf bitcoin-${s.version}.tar.gz && cd bitcoin-${s.version}
patch -p1 < ../waystone-experimental-v${s.version}.patch
cmake -B build -DBUILD_GUI=OFF -DENABLE_WALLET=OFF -DBUILD_TESTS=OFF -DBUILD_BENCH=OFF \\
  -DBUILD_FUZZ_BINARY=OFF -DENABLE_IPC=OFF -DWITH_ZMQ=OFF -DBUILD_UTIL=OFF -DBUILD_TX=OFF -DBUILD_WALLET_TOOL=OFF \\
  -DBUILD_KERNEL_LIB=OFF
cmake --build build -j"$(nproc)" --target bitcoind bitcoin-cli`)}
<p>Build packages (Ubuntu): ${code('build-essential cmake pkgconf python3 libevent-dev libboost-dev libssl-dev')}.
The same steps build on x86-64 and arm64 (aarch64) Linux. One file needs about 2.1 GB of memory: with less, add swap and
build with ${code('-j1')}. The patch carries SHRINCS (shrincs-c, MIT, C99) under
${code('src/waystone/shrincs/')} and compiles it with the C compiler of ${code('build-essential')}; nothing is
downloaded during the build.</p>
<h2>Run and connect</h2>
${pre(`mkdir -p $HOME/.waystone-v${RULES_VERSION}
build/bin/bitcoind ${flags}`)}
<p>${code(RULES_OPTION)} is required: without it the binary is a standard ${CHAIN} node with another
genesis block. The node refuses a data directory of another chain, so start with a new one. Check
${code(`${cli} getblockchaininfo`)}: ${code(`"waystone_rules_version": ${RULES_VERSION}`)} and the commits above under
${code('"waystone_drafts"')}; and ${code(`${cli} getblockhash 0`)}: ${code(GENESIS_HASH)}.</p>`,
  });
}

function status(v) {
  return layout(v, {
    path: '/status',
    page: 'status',
    title: 'Status',
    body: `<p>Live health of every service of ${SITE_NAME}; JSON: <a href="/status.json">/status.json</a>.</p>
<table id="status-table"><tr><td>loading…</td></tr></table>`,
  });
}

function licenses(v) {
  const { core, mempool, electrs, shrincs, repository } = SOURCES;
  const commit = sourceCommit(v);
  const sourceUrl = commit ? `${repository.url}/tree/${commit}` : repository.url;
  return layout(v, {
    path: '/licenses/',
    title: 'Source code and licenses',
    body: `<h2>Explorer (GNU AGPL-3.0, modified)</h2>
<p>The explorer at <a href="/">/</a> is a modified version of ${esc(mempool.name)}, licensed under the GNU Affero
General Public License v3.0. Corresponding source: upstream <a href="${esc(mempool.url)}">${esc(mempool.url)}</a> at
tag ${code(mempool.tag)}, commit ${code(mempool.commit)}, plus the modification
<a href="/licenses/waystone-branding-${esc(mempool.tag)}.patch">waystone-branding-${esc(mempool.tag)}.patch</a>
(${code(mempool.patch)} in <a href="${esc(sourceUrl)}">${esc(repository.name)}</a>, ${code(v.sourceRef)}, SHA-256
${code(v.brandingPatchSha256)}) and the build configuration in ${code(repository.path)}. No upstream logo or trademark is
used; ${SITE_NAME} is not affiliated with or endorsed by Mempool Space K.K.</p>
<h2>Esplora API (MIT)</h2>
<p>${esc(electrs.name)} at tag ${code(electrs.tag)}, commit ${code(electrs.commit)}, unmodified:
<a href="${esc(electrs.url)}">${esc(electrs.url)}</a>.</p>
<h2>Node (MIT, patched)</h2>
<p>Bitcoin Core ${esc(core.version)} from ${code(core.url)} (SHA-256 ${code(core.sha256)}) with
<a href="/node/waystone-experimental-v${esc(core.version)}.patch">waystone-experimental-v${esc(core.version)}.patch</a>
(${code(core.patch)}, SHA-256 ${code(v.corePatchSha256)}). The patch includes SHRINCS from
${link(shrincs.url, shrincs.name)} at commit
${code(shrincs.commit)}, unmodified, MIT License, Copyright (c) 2026 21 Fruits (its
${code('LICENSE')} is part of the patch, in ${code('src/waystone/shrincs/')}).</p>
<h2>Site, block producer, status (MIT)</h2>
<p>${code(repository.path)} in <a href="${esc(sourceUrl)}">${esc(repository.name)}</a> (${code(v.sourceRef)}),
MIT License, Copyright (c) DFX. They use @noble/curves and @noble/hashes (MIT). nginx (BSD-2-Clause) serves the
site.</p>`,
  });
}

const CSS = `:root{color-scheme:dark;--bg:#0f1420;--fg:#e6e9f0;--muted:#9aa3b5;--accent:#4fd1a5;--line:#263049}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif}
a{color:var(--accent)}.top{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:12px 20px;border-bottom:1px solid var(--line)}
.brand{font-weight:700;font-size:20px;text-decoration:none;color:var(--fg)}.badge{font-size:12px;color:#111;background:#f5c542;border-radius:4px;padding:2px 6px}
nav{display:flex;flex-wrap:wrap;gap:14px;margin-left:auto}nav a{text-decoration:none}nav a[aria-current]{text-decoration:underline}
nav .external small{display:block;font-size:10px;color:var(--muted)}main{max-width:960px;margin:0 auto;padding:20px}
table{border-collapse:collapse;width:100%;margin:12px 0}th,td{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
th{width:30%;color:var(--muted);font-weight:500}pre{background:#151c2c;border:1px solid var(--line);padding:12px;overflow:auto}
code{overflow-wrap:anywhere}.wide{overflow-x:auto}.wide table{min-width:760px}.wide th{width:auto}.wide a{overflow-wrap:anywhere}.wide code,time{white-space:nowrap}form{display:grid;gap:10px;max-width:640px}input{width:100%;padding:8px;background:#151c2c;color:var(--fg);border:1px solid var(--line)}
button{padding:8px 14px;background:var(--accent);border:0;color:#111;font-weight:600;cursor:pointer}
footer{max-width:960px;margin:24px auto;padding:0 20px;color:var(--muted);font-size:13px;border-top:1px solid var(--line)}
.ok{color:var(--accent)}.bad{color:#ff6b6b}`;

const JS = `(() => {
  const page = document.body.dataset.page;
  const el = (id) => document.getElementById(id);
  const text = (node, value) => { node.textContent = value; return node; };
  if (page === 'network' || page === 'status') {
    fetch('/status.json').then((r) => r.json()).then((status) => {
      if (page === 'network') {
        document.querySelectorAll('[data-live="tip"]').forEach((n) => text(n, status.tip ? status.tip.height + ' ' + status.tip.hash : 'unknown'));
        document.querySelectorAll('[data-live="ok"]').forEach((n) => { text(n, status.ok ? 'all services up' : 'degraded'); n.className = status.ok ? 'ok' : 'bad'; });
        return;
      }
      const table = el('status-table');
      table.replaceChildren();
      const row = (name, value, ok) => {
        const tr = table.insertRow();
        text(tr.insertCell(), name);
        const td = tr.insertCell();
        text(td, value);
        if (ok !== undefined) td.className = ok ? 'ok' : 'bad';
      };
      row('Overall', status.ok ? 'ok' : 'degraded', status.ok);
      row('Tip', status.tip ? status.tip.height + ' ' + status.tip.hash : 'unknown');
      for (const [name, service] of Object.entries(status.services)) {
        const details = Object.entries(service).filter(([key]) => key !== 'ok').map(([key, value]) => key + ': ' + (value instanceof Object ? JSON.stringify(value) : value)).join(', ');
        row(name, (service.ok ? 'ok' : 'down') + (details ? ' (' + details + ')' : ''), service.ok);
      }
      row('Checked', status.checkedAt);
    });
  }
})();`;

/**
 * Every file of the site's web root (path relative to the root, content), for `v`: `{ siteUrl, appUrl, blockIntervalS,
 * corePatchSha256, brandingPatchSha256, definitionSha256, sourceRef }`. run-site.sh copies ../sources.json to
 * standard/sources.json beside them.
 */
export function renderSite(v) {
  return {
    'docs/index.html': docs(v),
    'network/index.html': network(v),
    'standard/index.html': standard(v),
    'standard/build.json': definitionBuild(v),
    'node/index.html': node(v),
    'status/index.html': status(v),
    'licenses/index.html': licenses(v),
    'site-assets/site.css': CSS,
    'site-assets/site.js': JS,
  };
}

const EXPLORER_DESCRIPTION =
  'Waystone public test network explorer (unofficial fork of The Mempool Open Source Project, AGPL-3.0).';
export const BRANDED = '<!-- waystone.info -->';

/**
 * The built index.html of the explorer with the identity of waystone.info, as configuration of the build (no patch
 * hunk): title, descriptions, no meta tag or icon of the upstream site (og/twitter images, twitter accounts, domain,
 * favicons), the canonical link to `siteUrl`, the site's icon. Idempotent.
 */
export function brandExplorerIndex(html, siteUrl) {
  if (html.includes(BRANDED)) return html;
  const base = siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`;
  const description = (attr, name) => new RegExp(`(<meta ${attr}="${name}" content=")[^"]*(")`, 'g');
  // Both the customization script and its logo are cached independently by browsers and the CDN.
  return html
    .replace('src="/resources/customize.js"', 'src="/resources/customize.js?v=d53571e1bce5"')
    .replace(/<title>[^<]*<\/title>/, '<title>waystone.info - Public test network explorer</title>')
    .replace(description('name', 'description'), `$1${EXPLORER_DESCRIPTION}$2`)
    .replace(description('property', 'og:description'), `$1${EXPLORER_DESCRIPTION}$2`)
    .replace(description('name', 'twitter:description'), `$1${EXPLORER_DESCRIPTION}$2`)
    .replace(description('name', 'twitter:title'), '$1waystone.info$2')
    .replace(/[ \t]*<meta [^>]*(mempool\.space|"@mempool"|\/favicons\/|og:image)[^>]*>\n?/g, '')
    .replace(/[ \t]*<link [^>]*\/favicons\/[^>]*>\n?/g, '')
    .replace(
      /<link id="canonical" rel="canonical" href="[^"]*">/,
      // The explorer's OpenGraphService takes the template's og:image as its default image and falls back to an
      // upstream URL without one, so the template keeps an og:image: the site's own logo.
      `<link id="canonical" rel="canonical" href="${esc(base)}"><link rel="icon" type="image/svg+xml" href="/resources/waystone-icon.svg"><link rel="stylesheet" href="/resources/waystone-network.css"><meta property="og:image" content="${esc(base)}resources/waystone-logo.svg?v=70bb86459cb4">`,
    )
    .replace('</body>', `${BRANDED}</body>`);
}
