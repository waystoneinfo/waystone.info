// The rules of the Waystone and Wayscript drafts (lib/network.mjs DRAFTS) as the pages show them. The node alone judges
// witnesses: a submitted transaction does not carry the outputs it spends, so no service here could.
// test/standard.test.mjs compares every value with the node patch and with ../sources.json.
import { HRP } from './network.mjs';

const byteHex = (byte) => `0x${byte.toString(16).padStart(2, '0')}`;

/** P2MR: the scriptPubKey is OP_2 and a push of the 32-byte Merkle root; the address is bech32m. */
export const OUTPUT = Object.freeze({
  type: 'P2MR',
  witnessVersion: 2,
  programBytes: 32,
  scriptPubKeyPrefix: '5220',
  addressEncoding: 'bech32m',
  hrp: HRP,
  addressPrefix: `${HRP}1z`,
});

/** The components in their fixed order; SHRINCS signatures have no fixed size (5777 bytes when stateless) and cost it. */
export const COMPONENTS = Object.freeze([
  { bit: 0x01, name: 'secp256k1', keyBytes: 32, signatureBytes: 64, cost: 50 },
  { bit: 0x02, name: 'secp521r1', keyBytes: 66, signatureBytes: 131, cost: 131 },
  { bit: 0x40, name: 'SHRINCS', keyBytes: 48, signatureBytes: null, cost: null },
]);

export const STATELESS_SHRINCS_BYTES = 5777;
export const STATEFUL_SHRINCS_BYTES = Object.freeze({ min: 548, max: 4615 });
/** The context of SHRINCS signatures in Wayscript (ASCII). */
export const SHRINCS_CONTEXT = 'bitcoin0';

/** The only leaf version with rules, the depth of a script tree with the size of its hashes, and the first annex byte. */
export const LEAF_VERSION = byteHex(0xc2);
export const LEAF_VERSION_BYTES = 1;
export const MAX_PATH_HASHES = 128;
export const PATH_HASH_BYTES = 32;
export const ANNEX_PREFIX = byteHex(0x50);
/** The tags of the hashes in the tree: of a leaf (leaf version and script) and of two nodes, the smaller one first. */
export const MERKLE = Object.freeze({ leafTag: 'TapLeaf', branchTag: 'TapBranch' });

/** The limits of an element of the initial stack and of a push in the script. */
export const MAX_INITIAL_ELEMENT_BYTES = 6000;
export const MAX_PUSH_BYTES = 520;

/** The hash type is always the last byte of a signature. */
export const HASH_TYPES = Object.freeze([0x01, 0x02, 0x03, 0x81, 0x82, 0x83].map(byteHex));

export const SIGNATURE_MESSAGE = Object.freeze({
  tag: 'TapSighash',
  epoch: byteHex(0x01),
  leafPathTag: 'TapLeafPath',
  combineTag: 'TapCombine',
});

/** What an input may spend on signatures: the size of its serialized witness, plus `added` (BIP 342 adds 50). */
export const BUDGET = Object.freeze({
  startsAt: 'size of the serialized witness of the input',
  added: 0,
  unknownKeyTypeCost: 0,
});

/**
 * The seven defined key types: `{ type, components, publicKeyBytes, signatureBytes, cost }` (with a stateless SHRINCS
 * part).
 */
export const KEY_TYPES = Object.freeze(
  [0x01, 0x02, 0x03, 0x40, 0x41, 0x42, 0x43].map((type) => {
    const parts = COMPONENTS.filter(({ bit }) => type & bit);
    return {
      type: byteHex(type),
      components: parts.map(({ name }) => name).join(' + '),
      // The key type byte in front of the keys, the hash type byte behind the signatures.
      publicKeyBytes: parts.reduce((sum, part) => sum + part.keyBytes, 1),
      signatureBytes: parts.reduce((sum, part) => sum + (part.signatureBytes ?? STATELESS_SHRINCS_BYTES), 1),
      cost: parts.reduce((sum, part) => sum + (part.cost ?? STATELESS_SHRINCS_BYTES), 0),
    };
  }),
);

/**
 * How wallets of this network use the rules: a tree of one leaf, whose script is `scriptPrefix || public key ||
 * scriptSuffix` (OP_PUSHDATA1 with 147 bytes, then OP_CHECKSIG). `witness` has its elements from the first to the last.
 * The node does not require the profile.
 */
export const WALLET_PROFILE = Object.freeze({
  keyType: byteHex(0x43),
  leaves: 1,
  controlBlock: 'c2',
  scriptPrefix: '4c93',
  scriptSuffix: 'ac',
  scriptBytes: 150,
  hashType: byteHex(0x01),
  shrincsSignatures: 'stateless',
  witness: Object.freeze(['signature', 'script', 'controlBlock']),
  annex: 'none',
});
