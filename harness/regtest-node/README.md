# Waystone regtest node (rules version 3)

**Draft rules, not Bitcoin consensus. The coins of this chain have no value.** `waystone-experimental-v31.3.patch`
makes an isolated Bitcoin Core 31.3 regtest node enforce the published BIP drafts for Waystone (P2MR), Wayscript, Schnorr
signatures for secp521r1 and SHRINCS (BIP 363), at the commits in [`../sources.json`](../sources.json). None of them is
active on any Bitcoin network, and each draft may still change.

## Interface

- **Start option:** `-waystoneexperimental=1`, accepted on regtest only. Without it the binary is an unchanged regtest node.
- **Chain:** with the option, regtest is the chain of the "DFX test network v3".

  | Parameter | Value |
  | --- | --- |
  | chain name, HRP | `regtest`, `bcrt` |
  | genesis hash | `4afd0e6341011a3e8157a2d3f29bda85344e8e16a7037236317e07e515b6f87a` |
  | genesis header | nVersion 1, nTime 1798675200, nBits 0x207fffff, nNonce 1, Merkle root of Core's genesis coinbase |
  | message start | `d7 c1 d9 b3` |
  | subsidy halving interval | 210000 blocks |

- **Data directory:** a directory of another chain is refused before the node opens anything in it, also with
  `-reindex`. Start the network with a new, empty data directory.
- **`getblockchaininfo`:**
  - `waystone_rules_version` (number): 3 while the node enforces the rules, otherwise 0;
  - `waystone_drafts` (object): the pinned commits under `waystone`, `wayscript`, `secp521r1_schnorr` and `shrincs`, equal
    to `drafts.<name>.commit` in `sources.json`.

  The fields `waystone_experimental` and `waystone_triple` of the earlier rules are gone, so their clients refuse this node.
- **Mempool:** Core's policy is unchanged. A payment to a P2MR output relays; a spend of one is non-standard
  (`bad-txns-nonstandard-inputs`) and never enters the mempool. The producer mines spends with `generateblock`, which
  applies the full consensus rules. The drafts define no policy, and an invented one would look like part of them.
