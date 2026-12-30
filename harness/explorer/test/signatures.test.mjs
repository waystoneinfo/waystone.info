// The signature column of the explorer for P2MR inputs under the BIP drafts, on the patched upstream source (test/run.sh
// builds the bundle WAYSTONE_EXPLORER_UTILS of frontend/src/app/shared/transaction.utils.ts and names the patched checkout
// WAYSTONE_EXPLORER_SRC). The spends come from spends.mjs. No key is used; nothing is signed or sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  GRANT,
  ONE,
  TWO,
  checksig,
  filler,
  input,
  keyInput,
  merkleRoot,
  p2mrInput,
  push,
  statefulBytes,
  wayscriptKey,
  wayscriptSignature,
} from './spends.mjs';

const UTILS = process.env.WAYSTONE_EXPLORER_UTILS;
const SRC = process.env.WAYSTONE_EXPLORER_SRC;
if (!UTILS || !SRC) throw new Error('run through test/run.sh (WAYSTONE_EXPLORER_UTILS, WAYSTONE_EXPLORER_SRC)');
const {
  processInputSignatures,
  parseP2mrInput,
  inputSignatureNote,
  allInputsUnsigned,
  computeLeafHash,
  computeMerkleRoot,
  describeLeaf,
  shrincsMode,
  SighashFlag,
} = await import(UTILS);

const COMPONENTS = {
  0x01: ['secp256k1'],
  0x02: ['secp521r1'],
  0x03: ['secp256k1', 'secp521r1'],
  0x40: ['SHRINCS'],
  0x41: ['secp256k1', 'SHRINCS'],
  0x42: ['secp521r1', 'SHRINCS'],
  0x43: ['secp256k1', 'secp521r1', 'SHRINCS'],
};
const TYPES = Object.keys(COMPONENTS).map(Number);
const HASH_TYPES = {
  0x01: 'SIGHASH_ALL',
  0x02: 'SIGHASH_NONE',
  0x03: 'SIGHASH_SINGLE',
  0x81: 'SIGHASH_ALL | ACP',
  0x82: 'SIGHASH_NONE | ACP',
  0x83: 'SIGHASH_SINGLE | ACP',
};
const byte = (value) => value.toString(16).padStart(2, '0');
const kindOf = (vin) => parseP2mrInput(vin).kind;

function assertUnrecognized(vin, name) {
  assert.equal(kindOf(vin), 'unrecognized', name);
  assert.equal(inputSignatureNote(vin), 'unrecognized signature', name);
  assert.deepEqual(processInputSignatures(vin), [], name);
}

test('all seven key types: one signature, split by the fixed sizes, the SHRINCS part is the remainder', () => {
  for (const type of TYPES) {
    for (const depth of type & 0x40 ? [0, 1, 20, 255] : [0]) {
      const vin = keyInput(type, { depth });
      const name = `0x${byte(type)} depth ${depth}`;
      const { kind, leaf, signatures } = parseP2mrInput(vin);
      assert.equal(kind, 'signed', name);
      assert.equal(inputSignatureNote(vin), null, name);
      assert.deepEqual(processInputSignatures(vin), signatures, name);
      assert.equal(signatures.length, 1, name);
      assert.equal(signatures[0].signature, vin.witness[0], name);
      assert.equal(signatures[0].sighash, SighashFlag.ALL, name);
      const mode = depth ? `stateful, depth ${depth}` : 'stateless';
      const names = COMPONENTS[type].map((n) => (n === 'SHRINCS' ? `${n} ${mode}` : n)).join(' + ');
      assert.equal(
        signatures[0].label,
        `SIGHASH_ALL (Wayscript 0x${byte(type)}: ${names}; not verified by the explorer)`,
      );
      const [check] = leaf.checks;
      const sizes = { secp256k1: 64, secp521r1: 131, SHRINCS: depth ? statefulBytes(depth) : 5777 };
      assert.deepEqual(
        check.parts.map((part) => [part.name, part.bytes]),
        COMPONENTS[type].map((n) => [n, sizes[n]]),
        name,
      );
      assert.equal(check.parts.map((part) => part.signature).join('') + '01', vin.witness[0], name);
      assert.equal(byte(type) + check.parts.map((part) => part.key).join(''), wayscriptKey(type, 'wallet'), name);
    }
  }
  const largest = keyInput(0x43).witness;
  assert.equal(largest[0].length / 2, 5973);
  assert.equal(largest[1].length / 2, 150);
  assert.equal(largest[2], 'c2');
});

test('the six hash types are read from the last byte; every other one is unrecognized', () => {
  for (const type of TYPES) {
    for (let hashType = 0; hashType < 256; hashType++) {
      const vin = keyInput(type, { hashType });
      if (HASH_TYPES[hashType]) {
        const [signature] = processInputSignatures(vin);
        assert.equal(signature.sighash, hashType);
        assert.ok(signature.label.startsWith(`${HASH_TYPES[hashType]} (Wayscript`));
      } else {
        assertUnrecognized(vin, `0x${byte(type)} with hash type 0x${byte(hashType)}`);
      }
    }
  }
});

test('a signature one byte short or long, or of a missing component, is unrecognized', () => {
  for (const type of TYPES) {
    const signature = wayscriptSignature(type);
    assertUnrecognized(keyInput(type, { signature: signature.slice(2) }), `0x${byte(type)} short`);
    assertUnrecognized(keyInput(type, { signature: `00${signature}` }), `0x${byte(type)} long`);
    assertUnrecognized(keyInput(type, { signature: signature.slice(-2) }), `0x${byte(type)} hash type only`);
  }
  assertUnrecognized(keyInput(0x43, { signature: wayscriptSignature(0x03) }), 'no SHRINCS part');
  assertUnrecognized(keyInput(0x43, { signature: wayscriptSignature(0x42) }), 'no secp256k1 part');
});

test('SHRINCS: the first byte fixes the length, 0xff is stateless', () => {
  assert.equal(shrincsMode(filler('s', 5777, 'ff')), 'stateless');
  assert.equal(shrincsMode(filler('s', 5776, 'ff')), null);
  assert.equal(shrincsMode(''), null);
  for (const depth of [1, 8, 9, 32, 33, 255]) {
    const head = byte(255 - depth);
    assert.equal(shrincsMode(filler('s', statefulBytes(depth), head)), `stateful, depth ${depth}`);
    assert.equal(shrincsMode(filler('s', statefulBytes(depth) + 1, head)), null);
  }
  assert.equal(statefulBytes(1), 548);
});

test('a defined key type with key data of the wrong length, and an empty key, are unrecognized', () => {
  for (const type of TYPES) {
    const key = wayscriptKey(type);
    for (const wrong of [key.slice(0, -2), `${key}00`, byte(type)]) {
      assertUnrecognized(p2mrInput(checksig(wrong), [wayscriptSignature(type)]), `0x${byte(type)}, ${wrong.length / 2}`);
    }
  }
  assertUnrecognized(p2mrInput('00ac', [wayscriptSignature(1)]), 'empty key');
});

test('every other first byte is an unknown key type whose non-empty signature succeeds', () => {
  for (let type = 0; type < 256; type++) {
    if (COMPONENTS[type]) continue;
    const script = checksig(byte(type) + filler('key', 32));
    const vin = p2mrInput(script, ['aa']);
    assert.equal(kindOf(vin), 'unknown-key');
    assert.equal(
      inputSignatureNote(vin),
      `unknown key type 0x${byte(type)}: every non-empty signature succeeds`,
    );
    assert.deepEqual(processInputSignatures(vin), []);
    assert.equal(kindOf(p2mrInput(script, [''])), 'unsigned');
  }
});

test('the leaf version is the whole first byte of the control block; every one but 0xc2 is undefined', () => {
  for (let version = 0; version < 256; version++) {
    // 0x50 as the last element is an annex, so a single-leaf control block 0x50 cannot be used on its own.
    if (version === 0x50) continue;
    const vin = keyInput(0x43, { version });
    if (version === 0xc2) {
      assert.equal(kindOf(vin), 'signed');
      continue;
    }
    assert.equal(kindOf(vin), 'undefined-leaf');
    const hex = `0x${byte(version)}`;
    assert.equal(inputSignatureNote(vin), `undefined leaf version ${hex}: the script does not run`);
    assert.equal(describeLeaf(parseP2mrInput(vin).leaf).title, `Undefined leaf version ${hex}`);
  }
  // 0xc3 is no 0xc2 with a parity bit: the commitment covers the byte as it is.
  const [signature, script] = keyInput(0x43).witness;
  assertUnrecognized(input(keyInput(0x43).prevout.scriptpubkey, [signature, script, 'c3']), 'c3 on a c2 output');
  // An undefined leaf needs no stack element and no decodable script.
  assert.equal(kindOf(p2mrInput('ff', [], { version: 0xc0 })), 'undefined-leaf');
  assertUnrecognized(p2mrInput('ff', []), 'an undecodable Wayscript leaf');
});

test('Merkle paths of 0 to 128 steps prove the leaf; a longer, cut or changed one does not', () => {
  for (const steps of [0, 1, 2, 7, 128]) {
    const path = Array.from({ length: steps }, (_, i) => filler(`step/${i}`, 32));
    const vin = keyInput(0x42, { path });
    const { kind, leaf } = parseP2mrInput(vin);
    assert.equal(kind, 'signed', `${steps} steps`);
    assert.deepEqual(leaf.path, path);
    assert.equal(leaf.controlBytes, 1 + 32 * steps);
    assert.equal(leaf.root, vin.prevout.scriptpubkey.slice(4));
    assert.equal(leaf.leaf, computeLeafHash(vin.witness[1], 0xc2));
    assert.equal(leaf.leaf, merkleRoot(vin.witness[1]));
    assert.equal(computeMerkleRoot(vin.witness[1], 0xc2, path), merkleRoot(vin.witness[1], 0xc2, path));
    const cut = structuredClone(vin);
    cut.witness[2] = cut.witness[2].slice(0, -2) || '';
    assertUnrecognized(cut, `${steps} steps, cut`);
    const changed = structuredClone(vin);
    changed.witness[2] += '00'.repeat(32);
    assertUnrecognized(changed, `${steps} steps and another one`);
  }
  assertUnrecognized(keyInput(1, { path: Array(129).fill('11'.repeat(32)) }), '129 steps');
});

test('an annex is stripped and shown, whatever the leaf version', () => {
  for (const annex of ['50', `50${filler('annex', 40)}`]) {
    const vin = keyInput(0x43, { annex });
    const { kind, leaf } = parseP2mrInput(vin);
    assert.equal(kind, 'signed');
    assert.equal(leaf.annex, annex);
    assert.equal(parseP2mrInput(keyInput(0x43, { annex, version: 0xc0 })).leaf.annex, annex);
  }
  assert.equal(parseP2mrInput(keyInput(0x43)).leaf.annex, undefined);
  const spk = keyInput(1).prevout.scriptpubkey;
  assertUnrecognized(input(spk, ['50']), 'one element that starts with 0x50 is no annex');
  assertUnrecognized(input(spk, ['c2', '50aa']), 'nothing but a control block beside the annex');
});

test('scripts with several keys: the first key takes the top element, empty signatures are no signatures', () => {
  const [a, b, c] = [0x01, 0x02, 0x43].map((type, i) => wayscriptKey(type, `key ${i}`));
  const [sa, sb, sc] = [0x01, 0x02, 0x43].map((type, i) => wayscriptSignature(type, { label: `signature ${i}` }));
  const both = `${push(a)}ad${push(b)}ac`;
  const two = parseP2mrInput(p2mrInput(both, [sb, sa]));
  assert.deepEqual(two.signatures.map((s) => s.signature), [sa, sb]);
  assert.equal(two.leaf.required, 2);
  assert.equal(describeLeaf(two.leaf).title, 'All 2 keys must sign');
  assertUnrecognized(p2mrInput(both, [sa, sb]), 'swapped');
  assertUnrecognized(p2mrInput(both, [sa]), 'one element for two keys');

  const threshold = `${push(a)}ac${push(b)}ba${push(c)}ba529c`;
  const some = parseP2mrInput(p2mrInput(threshold, [sc, '', sa]));
  assert.equal(some.kind, 'signed');
  assert.deepEqual(some.leaf.checks.map((check) => check.signed), [true, false, true]);
  assert.equal(some.leaf.required, 2);
  assert.equal(describeLeaf(some.leaf).title, '2 of 3 keys must sign');
  assert.equal(kindOf(p2mrInput(threshold, ['', '', ''])), 'unsigned');
  assertUnrecognized(p2mrInput(threshold.replace(/529c$/, '549c'), [sc, sb, sa]), '4 of 3');

  // Time locks before, between and after the checks do not move the keys.
  for (const script of [`5ab275${checksig(a)}`, `03102700b175${checksig(a)}`, `${push(a)}ad5ab2`]) {
    assert.equal(kindOf(p2mrInput(script, [sa])), 'signed', script);
  }
  // Signatures of a known and of an unknown key type in one script show the known one.
  const mixed = p2mrInput(`${push('04aa')}ad${push(b)}ac`, [sb, 'ff']);
  assert.equal(processInputSignatures(mixed).length, 1);
  assert.match(describeLeaf(parseP2mrInput(mixed).leaf).text, /unknown key type; every non-empty signature succeeds/);
  // Scripts the explorer does not decode keep their proven leaf.
  for (const [script, stack] of [
    ['51', []],
    [`63${checksig(a)}68`, [sa, '01']],
    [`4d`, [sa]],
    [`20aa`, [sa]],
    [`5ab2`, []],
  ]) {
    const vin = p2mrInput(script, stack);
    assertUnrecognized(vin, script);
    assert.equal(parseP2mrInput(vin).leaf.checks, null);
    assert.equal(describeLeaf(parseP2mrInput(vin).leaf).title, 'Script revealed');
  }
});

test('the words of a revealed leaf, with the recommendation of the drafts where a path has only secp256k1', () => {
  const advice = /recommend that every spending path requires at least one secp521r1 or SHRINCS signature/;
  for (const type of TYPES) {
    const { title, text } = describeLeaf(parseP2mrInput(keyInput(type)).leaf);
    const n = COMPONENTS[type].length;
    assert.equal(title, n > 1 ? `All ${n} signatures are required` : 'One signature is required');
    assert.match(text, /The network node checks the signatures\./);
    assert.equal(advice.test(text), type === 0x01, `0x${byte(type)}`);
  }
  assert.match(
    describeLeaf(parseP2mrInput(keyInput(0x43)).leaf).text,
    /^One key of type 0x43 requires secp256k1, secp521r1 and SHRINCS together\./,
  );
  const [k1, k2] = [wayscriptKey(0x01), wayscriptKey(0x42)];
  const [s1, s2] = [wayscriptSignature(0x01), wayscriptSignature(0x42)];
  const text = (script, stack) => describeLeaf(parseP2mrInput(p2mrInput(script, stack)).leaf).text;
  assert.doesNotMatch(text(`${push(k1)}ad${push(k2)}ac`, [s2, s1]), advice);
  assert.match(text(`${push(k1)}ac${push(k2)}ba519c`, ['', s1]), advice);
  assert.match(text(checksig('04aa'), ['01']), advice);
});

test('transfers of one and two inputs read as signed on every input', () => {
  for (const tx of [ONE, TWO]) {
    for (const vin of tx.vin) {
      assert.equal(kindOf(vin), 'signed');
      assert.equal(processInputSignatures(vin)[0].signature, vin.witness[0]);
    }
  }
  assert.equal(TWO.vin.length, 2);
  assert.notEqual(TWO.vin[0].witness[0], TWO.vin[1].witness[0]);
});

test('a P2MR input without a witness, with an empty witness or an empty signature is unsigned, not unrecognized', () => {
  const [vin] = ONE.vin;
  const spk = vin.prevout.scriptpubkey;
  for (const witness of [undefined, [], ['', vin.witness[1], 'c2']]) {
    const unsigned = input(spk, witness);
    assert.deepEqual(processInputSignatures(unsigned), []);
    assert.equal(inputSignatureNote(unsigned), null);
    assert.equal(kindOf(unsigned), 'unsigned');
  }
});

test('malformed witnesses are unrecognized', () => {
  const [signature, script, control] = ONE.vin[0].witness;
  const spk = ONE.vin[0].prevout.scriptpubkey;
  const cases = {
    'another P2MR output (it does not commit to the leaf)': input(TWO.vin[0].prevout.scriptpubkey, [
      signature,
      script,
      control,
    ]),
    'a leaf script one byte short': input(spk, [signature, script.slice(0, -2), control]),
    'upper-case hex': input(spk, [signature.toUpperCase(), script, control]),
    'odd-length hex': input(spk, [`${signature}0`, script, control]),
    'a non-hex item': input(spk, [signature, script, 'zz']),
    'a non-string item': input(spk, [signature, script, 0xc2]),
    'one item': input(spk, [signature]),
    'two items': input(spk, [signature, script]),
    'four items (two signatures)': input(spk, [signature, signature, script, control]),
    'an empty control block': input(spk, [signature, script, '']),
    'a P2TR control block': input(spk, [signature, script, `c1${'00'.repeat(32)}`]),
  };
  for (const [name, vin] of Object.entries(cases)) assertUnrecognized(vin, name);
});

test('inputs that spend no P2MR output are read exactly as upstream reads them', () => {
  const [p2mr] = ONE.vin;
  const program = p2mr.prevout.scriptpubkey.slice(4);
  // The same witness on outputs that are not exactly OP_2 OP_PUSHBYTES_32 <32 bytes>.
  for (const spk of [
    `5320${program}`,
    `5120${program}`,
    `0020${program}`,
    `5221${program}00`,
    `521f${program.slice(2)}`,
    `5220${program.toUpperCase()}`,
  ]) {
    const vin = input(spk, p2mr.witness, spk.startsWith('5120') ? 'v1_p2tr' : 'unknown');
    assert.equal(parseP2mrInput(vin), null, spk);
    assert.equal(inputSignatureNote(vin), null, spk);
    assert.deepEqual(processInputSignatures(vin), [], spk);
  }
  // No prevout (a coinbase or an unknown previous output).
  assert.equal(parseP2mrInput({ is_coinbase: true, witness: [] }), null);
  assert.deepEqual(processInputSignatures({ is_coinbase: true }), []);

  // Signed upstream paths keep their readings: the P2WPKH grant, a P2TR key path, a P2PKH scriptSig.
  const grant = GRANT;
  assert.equal(grant.vin[0].prevout.scriptpubkey_type, 'v0_p2wpkh');
  const [der] = processInputSignatures(grant.vin[0]);
  assert.equal(der.signature, grant.vin[0].witness[0]);
  assert.equal(der.sighash, SighashFlag.ALL);
  assert.equal(der.label, undefined);
  assert.equal(inputSignatureNote(grant.vin[0]), null);
  const schnorr = 'ab'.repeat(64);
  assert.deepEqual(processInputSignatures(input(`5120${program}`, [schnorr], 'v1_p2tr')), [
    { signature: schnorr, sighash: SighashFlag.DEFAULT },
  ]);
  assert.deepEqual(processInputSignatures(input(`5120${program}`, [`${schnorr}83`], 'v1_p2tr')), [
    { signature: `${schnorr}83`, sighash: 0x83 },
  ]);
  const p2pkh = {
    ...input(`76a914${'11'.repeat(20)}88ac`, undefined, 'p2pkh'),
    scriptsig_asm: `OP_PUSHBYTES_71 ${grant.vin[0].witness[0]} OP_PUSHBYTES_33 ${grant.vin[0].witness[1]}`,
  };
  assert.deepEqual(processInputSignatures(p2pkh), [{ signature: grant.vin[0].witness[0], sighash: SighashFlag.ALL }]);
  // An unsigned P2WPKH input stays unsigned.
  const unsigned = input(grant.vin[0].prevout.scriptpubkey, [], 'v0_p2wpkh');
  assert.deepEqual(processInputSignatures(unsigned), []);
  assert.equal(inputSignatureNote(unsigned), null);
});

test('every other upstream input type keeps its reading (p2pk, multisig, p2sh with and without witness, p2wsh)', () => {
  const [der, pubkey] = GRANT.vin[0].witness;
  const der83 = `${der.slice(0, -2)}83`;
  const sig = (signature, sighash) => ({ signature, sighash });
  const hash20 = '11'.repeat(20);
  const cases = {
    p2pk: [{ ...input(`21${pubkey}ac`, undefined, 'p2pk'), scriptsig_asm: `OP_PUSHBYTES_71 ${der}` }, [sig(der, 1)]],
    multisig: [
      {
        ...input(`5121${pubkey}51ae`, undefined, 'multisig'),
        scriptsig_asm: `OP_0 OP_PUSHBYTES_71 ${der} OP_PUSHBYTES_71 ${der83}`,
      },
      [sig(der, 1), sig(der83, 0x83)],
    ],
    'p2sh-p2wpkh (witness)': [
      { ...input(`a914${hash20}87`, [der, pubkey], 'p2sh'), scriptsig_asm: `OP_PUSHBYTES_22 0014${hash20}` },
      [sig(der, 1)],
    ],
    'p2sh multisig (scriptSig and redeem script)': [
      {
        ...input(`a914${hash20}87`, undefined, 'p2sh'),
        scriptsig_asm: `OP_0 OP_PUSHBYTES_71 ${der83} OP_PUSHBYTES_37 5121${pubkey}51ae`,
        inner_redeemscript_asm: `OP_PUSHNUM_1 OP_PUSHBYTES_33 ${pubkey} OP_PUSHNUM_1 OP_CHECKMULTISIG`,
      },
      [sig(der83, 0x83)],
    ],
    p2wsh: [
      input(`0020${'22'.repeat(32)}`, ['', der, der83, `5121${pubkey}51ae`], 'v0_p2wsh'),
      [sig(der, 1), sig(der83, 0x83)],
    ],
    'p2wsh without signature': [input(`0020${'22'.repeat(32)}`, ['', `5121${pubkey}51ae`], 'v0_p2wsh'), []],
    // esplora omits `witness` for an input without one
    'p2wpkh without witness': [input(GRANT.vin[0].prevout.scriptpubkey, undefined, 'v0_p2wpkh'), []],
    'p2wsh without witness': [input(`0020${'22'.repeat(32)}`, undefined, 'v0_p2wsh'), []],
  };
  for (const [name, [vin, expected]] of Object.entries(cases)) {
    assert.deepEqual(processInputSignatures(vin), expected, name);
    assert.equal(parseP2mrInput(vin), null, name);
    assert.equal(inputSignatureNote(vin), null, name);
  }
});

test('default mode: only transactions whose every input is proven unsigned count as all unsigned', () => {
  const read = (vins) => [
    vins.map((vin) => processInputSignatures(vin)),
    vins.map((vin) => inputSignatureNote(vin)),
  ];
  const [p2mr] = ONE.vin;
  const spk = p2mr.prevout.scriptpubkey;
  const grant = GRANT.vin[0];
  const malformed = input(spk, [p2mr.witness[0], p2mr.witness[1], 'c3']);
  const empty = input(spk, []);
  const cases = {
    'a one-input transfer': [ONE.vin, false],
    'a two-input transfer': [TWO.vin, false],
    'an undefined leaf version': [[keyInput(0x43, { version: 0xc0 })], false],
    'an unknown key type': [[p2mrInput(checksig('04aa'), ['01'])], false],
    'the P2WPKH grant': [[grant], false],
    'an unrecognized P2MR input': [[malformed], false],
    'two unrecognized P2MR inputs': [[malformed, malformed], false],
    'an unrecognized and an empty P2MR input': [[malformed, empty], false],
    'one P2MR input without witness': [[empty], true],
    'two P2MR inputs without witness': [[empty, input(spk, undefined)], true],
    'an unsigned P2WPKH and an empty P2MR input': [[input(grant.prevout.scriptpubkey, [], 'v0_p2wpkh'), empty], true],
    'a signed P2WPKH and an empty P2MR input': [[grant, empty], false],
  };
  for (const [name, [vins, expected]] of Object.entries(cases)) {
    assert.equal(allInputsUnsigned(...read(vins)), expected, name);
  }
});

test('the patched transaction list: notes before unsigned, labels as tooltips, no input with a note counts as unsigned', () => {
  const dir = join(SRC, 'frontend/src/app/components/transactions-list');
  const html = readFileSync(join(dir, 'transactions-list.component.html'), 'utf8');
  const ts = readFileSync(join(dir, 'transactions-list.component.ts'), 'utf8');
  const scss = readFileSync(join(dir, 'transactions-list.component.scss'), 'utf8');
  const column = html.slice(
    html.indexOf('<div class="sig-stack">'),
    html.indexOf('</div>', html.indexOf('<div class="sig-stack">')),
  );
  const unrecognized = column.indexOf("@if (tx['_sigNotes']?.[vindex]; as note) {");
  const unsigned = column.indexOf("} @else if (!tx['_sigs']?.[vindex]?.length) {");
  assert.ok(unrecognized >= 0 && unsigned > unrecognized, 'the branch of the notes comes first');
  assert.match(
    column.slice(unrecognized, unsigned),
    /class="sig sig-key sig-unrecognized" \[ngbTooltip\]="note"/,
  );
  assert.match(column.slice(unrecognized, unsigned), /\['fas', 'circle-question'\]/);
  assert.match(column.slice(unsigned), /class="sig sig-key sig-no-lock" ngbTooltip="unsigned"[\s\S]*'lock-open'/);
  assert.match(column, /\[ngbTooltip\]="sig\.label \|\| sighashLabels\[sig\.sighash\]"/);
  assert.equal(
    html.match(/\[ngbTooltip\]="sigInfo\.sig\.label \|\| sighashLabels\[sigInfo\.sig\.sighash\]"/g)?.length,
    2,
  );
  assert.doesNotMatch(html, /\[ngbTooltip\]="sighashLabels\[/);
  assert.match(ts, /tx\['_sigNotes'\] = tx\.vin\.map\(vin => inputSignatureNote\(vin\)\);/);
  assert.match(ts, /\|\| allInputsUnsigned\(tx\['_sigs'\], tx\['_sigNotes'\]\);/);
  assert.match(scss, /&\.sig-unrecognized \{\n\t\t--sigColor: var\(--grey\);\n\t\}/);
  // The icon of the notes is registered by upstream (faQuestionCircle is circle-question).
  assert.match(
    readFileSync(join(SRC, 'frontend/src/app/shared/shared.module.ts'), 'utf8'),
    /library\.addIcons\(faQuestionCircle\);/,
  );
});
