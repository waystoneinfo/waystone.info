// The rules of the Waystone and Wayscript drafts (lib/network.mjs DRAFTS) as the pages show them. The node alone judges
// witnesses: a submitted transaction does not carry the outputs it spends, so no service here could.
// test/standard.test.mjs compares every value with the node patch.

/** The components in their fixed order; SHRINCS signatures have no fixed size (5777 bytes when stateless) and cost it. */
export const COMPONENTS = Object.freeze([
  { bit: 0x01, name: 'secp256k1', keyBytes: 32, signatureBytes: 64, cost: 50 },
  { bit: 0x02, name: 'secp521r1', keyBytes: 66, signatureBytes: 131, cost: 131 },
  { bit: 0x40, name: 'SHRINCS', keyBytes: 48, signatureBytes: null, cost: null },
]);

export const STATELESS_SHRINCS_BYTES = 5777;

const byteHex = (byte) => `0x${byte.toString(16).padStart(2, '0')}`;

/** The only leaf version with rules, the depth of a script tree and the limit of an element of the initial stack. */
export const LEAF_VERSION = byteHex(0xc2);
export const MAX_PATH_HASHES = 128;
export const MAX_INITIAL_ELEMENT_BYTES = 6000;

/** The seven defined key types: `{ type, components, publicKeyBytes, signatureBytes }` (with a stateless SHRINCS part). */
export const KEY_TYPES = Object.freeze(
  [0x01, 0x02, 0x03, 0x40, 0x41, 0x42, 0x43].map((type) => {
    const parts = COMPONENTS.filter(({ bit }) => type & bit);
    return {
      type: byteHex(type),
      components: parts.map(({ name }) => name).join(' + '),
      // The key type byte in front of the keys, the hash type byte behind the signatures.
      publicKeyBytes: parts.reduce((sum, part) => sum + part.keyBytes, 1),
      signatureBytes: parts.reduce((sum, part) => sum + (part.signatureBytes ?? STATELESS_SHRINCS_BYTES), 1),
    };
  }),
);
