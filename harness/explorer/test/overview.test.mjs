import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const { flow, walletHistory, reveal, waystoneAddress, waystoneScript, resolveWaystone, firstValueFrom, of, throwError }
  = await import(process.env.WAYSTONE_EXPLORER_UTILS);
const dir = new URL('fixtures/', import.meta.url);
function fixture(prefix) {
  const file = readdirSync(dir).find(s => s.startsWith(prefix));
  return JSON.parse(readFileSync(new URL(file, dir)));
}
const transfer = fixture('fceddd');
const address = transfer.vin[0].prevout.scriptpubkey_address;
const script = transfer.vin[0].prevout.scriptpubkey;

test('the address must encode this exact test-network program and checksum', () => {
  assert.equal(waystoneAddress(script), address);
  assert.equal(waystoneScript(address.toUpperCase()), script);
  assert.equal(waystoneScript(address), script);
  for (const invalid of ['B' + address.slice(1), address.slice(0, -1) + 'a', 'bc' + address.slice(4), 'bcrt1z', '']) {
    assert.equal(waystoneScript(invalid), null);
  }
  assert.equal(waystoneAddress('5120' + script.slice(4)), null);
});

test('one commitment per input, no inferred rule at receipt', () => {
  const f = flow(transfer);
  assert.equal(f.amount, 10000);
  assert.equal(f.total, 8330);
  assert.equal(f.fee, 1670);
  assert.equal(f.outputs.find(v => v.returning).value, 4330);
  assert.equal(f.inputs[0].proof.type, 'triple');
  assert.equal(flow(fixture('d781')).inputs.filter(i => i.proof).length, 2);
  const first = walletHistory(address, [fixture('2f37')], [{value: 10000}]);
  assert.equal(first.moves[0].delta, 10000);
  assert.equal(first.unspent, 10000);
  assert.deepEqual(first.proofs, []);
  const history = walletHistory(address, [transfer, transfer, fixture('2f37')], null);
  assert.equal(history.moves.length, 2);
  assert.equal(history.moves[0].delta, -5670);
  assert.equal(history.moves[0].fee, 1670);
  assert.equal(history.proofs.length, 1);
  const mixed = fixture('d781');
  mixed.vin[1].prevout = transfer.vin[0].prevout;
  assert.equal(walletHistory(mixed.vin[0].prevout.scriptpubkey_address, [mixed], []).moves[0].fee, null);
});

test('flow ribbons conserve sats for a spend, a reward and an incomplete input', () => {
  const tx = fixture('fceddd');
  const f = flow(tx);
  assert.deepEqual(f.bands.map(b => [b.kind, b.value]), [['out', 4000], ['back', 4330], ['cost', 1670]]);
  const thickness = f.bands.map(b => Number(b.path.split(' v')[1].split(' ')[0]));
  assert.deepEqual(thickness, [4000, 4330, 1670].map(value => 48 * value / 10000));
  assert.equal(f.bands.reduce((sum, b) => sum + b.value, 0), f.amount);
  assert.deepEqual(flow(fixture('d781')).p2mrInputs.map(i => i.index), [0, 1]);
  tx.vin[0].prevout = null;
  for (const is_coinbase of [false, true]) {
    tx.vin[0].is_coinbase = is_coinbase;
    assert.deepEqual(flow(tx).bands.map(b => [b.kind, b.value]), [['out', 8330]]);
  }
  tx.vout.forEach(v => { v.value = 0; });
  assert.deepEqual(flow(tx).bands, []);
});

test('unavailable inputs, unconfirmed transactions and block rewards remain distinct', () => {
  const tx = fixture('fceddd');
  tx.status = { confirmed: false };
  tx.vin[0].prevout = null;
  assert.equal(flow(tx).fee, null);
  const h = walletHistory(address, [tx], []);
  assert.equal(h.incomplete, true);
  assert.equal(h.moves[0].delta, null);
  assert.equal(h.moves[0].pending, true);
  tx.vin[0].is_coinbase = true;
  assert.equal(flow(tx).coinbase, true);
  assert.equal(flow(tx).fee, null);
});

test('legacy revealed path requires the committed sibling and a well-formed witness', () => {
  const tx = fixture('51f0');
  const v = tx.vin[0];
  const proof = reveal(v, tx.txid, 0);
  assert.equal(proof.type, 'legacy');
  assert.equal(proof.sibling, v.witness[2].slice(2));
  for (const index of [0, 1, 2]) {
    const copy = structuredClone(v);
    copy.witness[index] = copy.witness[index].slice(2);
    assert.equal(reveal(copy, tx.txid, 0), null);
  }
  v.witness[2] = 'c3' + '00'.repeat(32);
  assert.equal(reveal(v, tx.txid, 0), null);
});

test('hash resolution, ambiguity, not found, failures, heights, outpoints and addresses', async () => {
  const missing = (status = 404) => throwError(() => ({status}));
  const api = {
    getTransaction$: hash => of({txid:hash}),
    getBlock$: () => missing(),
    getAddressesByPrefix$: () => of([address]),
  };
  const search = q => firstValueFrom(resolveWaystone(api, q, 9000, /^never$/));
  for (const prefix of ['00a7', '0a09', 'fceddd']) {
    const id = fixture(prefix).txid;
    assert.equal((await search(id.toUpperCase())).options[0].path, '/tx/');
    assert.equal((await search(id + ':0')).options[0].value, id + ':0');
  }
  assert.equal((await search('7127')).options[0].path, '/block/');
  assert.deepEqual((await search('9010')).options, []);
  assert.equal((await search(address.slice(0, 15))).options[0].value, address);
  assert.equal((await search(address.toUpperCase())).options[0].value, address);
  assert.deepEqual((await search('B' + address.slice(1))).options, []);
  api.getBlock$ = id => of({id});
  const hash = transfer.status.block_hash;
  assert.equal((await search(hash)).options.length, 2);
  api.getTransaction$ = () => missing();
  assert.equal((await search(hash)).options[0].path, '/block/');
  api.getBlock$ = () => missing();
  assert.deepEqual((await search(hash)).options, []);
  api.getBlock$ = () => missing(503);
  assert.equal((await search(hash)).retry, true);
});
