# Rollout: Waystone test network v3 (the BIP drafts)

For the operator who changes the running node, producer and site of <https://waystone.info/>. The network moves from
generation 2 (standard regtest genesis `0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206`) to
generation 3: the published BIP drafts Waystone (P2MR), Wayscript, secp521r1 Schnorr signatures and SHRINCS (BIP 363), on a
new chain. The drafts are not active Bitcoin consensus and the coins of both chains have no value.

**Three rules**

1. The old chain is never deleted, moved or opened by the new node. Everything new gets new directories.
2. Never run `run-site.sh` on the host: `down` and `reset` delete the node's data directory and the producer's state.
   They refuse a directory that `run-site.sh up` of this version did not create (it has no file
   `.created-by-run-site`), and so refuse the old chain; never create that file by hand. Other directories in its settings do
   not make it safe: `down` ends every process of the service users, so also the old node. On the host use the host's own
   service manager.
3. Stop at the first check that does not show the expected output, and go back (section 9). A program that is still
   starting or ending is no such check: every step that has to wait does so with `wait_for` (section 3), and the checks
   behind it count only after its `ok`. `TIMEOUT` means "not yet", not "wrong": do not go on, read what the step says
   about it, and repeat the wait while the program still works. Go back when the program has ended with an error or
   does not get ahead.

**Order:** node and site, then wallet-api, then the app. A merge of wallet-api may reach DEV before the node is switched.
That is harmless: wallet-api asks the node for `waystone_rules_version` 3 and the genesis hash below and answers 503
"unavailable" until both match; it signs, submits and rolls back nothing. The reverse is harmless too: the older
wallet-api looks for a field the new node no longer reports and is unavailable as well.

## 1. Artefacts

| Artefact | Value | Check |
| --- | --- | --- |
| This repository | the commit of `develop` that contains this file; write it down in section 3 | `git rev-parse HEAD` |
| Bitcoin Core 31.3 tarball, `bitcoin-31.3.tar.gz` | SHA-256 `f8fcd5f3dac6bde0b6de7ea3f4b3b72aa2c302d858e20830757df2201d9b3550` | `regtest-node/run.sh` refuses any other |
| Node patch, `harness/regtest-node/waystone-experimental-v31.3.patch` | SHA-256 `671ed81f797890eb4adf151b8f777651bd99f1ee8bbcc52f20d03bb7285d9271` | `sha256sum` |
| SHRINCS files, `src/waystone/shrincs/` inside the node patch, [21Fruits/shrincs-c](https://github.com/21Fruits/shrincs-c) at `34992dc17533c29c7f61d58eebd37ee740e4ab3a` | the five hashes below | covered by the hash of the node patch |
| Explorer patch, `harness/explorer/waystone-branding-v3.3.2.patch` | SHA-256 `6454d51a354abde705661b280e849ffe504059608bd828a66a8f145bde7895ef` | `sha256sum` |
| mempool v3.3.2 | commit `9b75f724f8002fdb78d6e6e5ba004cc75b06bf51` | `run-site.sh` refuses any other |
| electrs v3.3.0 (unchanged) | commit `141215c349d5cfbabf8f2b925f3dcea59fed0510` | `run-site.sh` refuses any other |

| SHRINCS file | SHA-256 |
| --- | --- |
| `LICENSE` | `28d25e0b49e69ace9d56fd9d54e11de5fd4fa3e75eabc7399ca059778ba00512` |
| `sha256.c` | `3f078b4a5f11d376f66edf5af92c53546601acf69e5247b3456adaa9948cf1d8` |
| `sha256.h` | `dc4bf6829c67ff94c942d8801d5123e53d4c7e9f65f2d884a18ceb1c490defcf` |
| `shrincs.c` | `7c3386c242922196e376435c30366aed97676f3bbc6129cfb7260eb4396bce91` |
| `shrincs.h` | `64a1f919ce0c40412b83c955639f21f92da813cfecf5fcab94ed39e7c6b6a1f3` |

The network they make:

| Parameter | Value |
| --- | --- |
| chain, address prefix | `regtest`, `bcrt1` |
| genesis hash | `4afd0e6341011a3e8157a2d3f29bda85344e8e16a7037236317e07e515b6f87a` |
| message start | `d7c1d9b3` |
| rules version | 3 |
| subsidy | 50 BTC per block, halving every 210000 blocks |

The genesis block has the time 1798675200 (2026-12-31 00:00 UTC). On a host whose clock is more than two hours
behind it the node cannot run this chain.

## 2. Build and prove, on a disposable machine

A machine of the host's architecture and Ubuntu release with root, Node.js 24 and about 30 GB of free disk. **Not the
host**: this section uses `run-site.sh`, which deletes chains.

```bash
git clone https://github.com/waystoneinfo/waystone.info.git && cd waystone.info   # check the commit
sha256sum harness/regtest-node/*.patch harness/explorer/*.patch                   # equal to section 1
npm ci
export WAYSTONE_HARNESS=1
bash harness/regtest-node/run.sh          # builds bitcoind, bitcoin-cli and waystone-draft-vectors, then every check
bash harness/site/run-site.sh up          # the whole site on 127.0.0.1:4080
bash harness/site/run-site.sh smoke
bash harness/site/run-site.sh down
```

Expected: `run.sh` prints `== patch sha256` with the hash of section 1, runs the vectors of the drafts in the node's own
code (`waystone-draft-vectors`, a check only; it is not installed on the host), the rules on and off and the refusal of
other data directories, and ends with `== evidence in …`; `smoke` ends with `== smoke passed`. On a machine with 2 GiB of
memory add 2 GiB of swap and set `WAYSTONE_BUILD_JOBS=1`. Then build the files of the public
site. Only the explorer builds again; the node and electrs come from the cache:

```bash
export WAYSTONE_SITE_URL=https://waystone.info/ WAYSTONE_SOURCE_REF="$(git rev-parse HEAD)"
export WAYSTONE_APP_URL=...               # the wallet address the running site links today
bash harness/site/run-site.sh up          # do not run `smoke` with this URL: it would test the public site
tar -C /var/lib -czf waystone-v3.tar.gz waystone-explorer/bin waystone-explorer/mempool waystone-site/app waystone-site/www
sha256sum waystone-v3.tar.gz | tee waystone-v3.tar.gz.sha256
bash harness/site/run-site.sh down
```

The archive holds programs and pages only: no login, no chain, no queue.

## 3. Read the host, change nothing

The layout of the host is not described in this repository. The names below are those of `run-site.sh`; compare each
with the running services and correct it before going on.

```bash
# TO CHECK ON THE HOST: old paths, users and ports
OLD_NODE=/var/lib/waystone-explorer/node          # data directory of the running node
OLD_BIN=/var/lib/waystone-explorer/bin            # bitcoind, bitcoin-cli, electrs
OLD_ELECTRS=/var/lib/waystone-explorer/electrs    # daemon/ (login) and db/
OLD_PRODUCER=/var/lib/waystone-site/producer      # rpc.json, queue.json
OLD_STATUS=/var/lib/waystone-site/status          # rpc.json
RPC_PORT=18443
SYNC_LOGIN=walletsync                             # user name in the login file of the wallet-api sync service
# the systemd units of the old services, in the order in which they stop; nginx is not one of them
OLD_UNITS=(waystone-producer waystone-status waystone-backend waystone-electrs waystone-node)
# new paths, without a space in them, all on a disk with room for them, and the names of the new units; none may exist yet
NEW=/var/lib/waystone-v3
NEW_UNITS=(waystone-v3-producer waystone-v3-status waystone-v3-backend waystone-v3-electrs waystone-v3-node)
```

```bash
ps -eo user,args | grep -E 'bitcoind|electrs|site.mjs|dist/index.js|nginx: master'   # users, paths, flags
old_cli() { runuser -u waystone-explorer -- "$OLD_BIN/bitcoin-cli" -regtest -datadir="$OLD_NODE" -rpcport="$RPC_PORT" "$@"; }
old_cli getblockhash 0          # 0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206
HEIGHT="$(old_cli getblockcount)"; echo "$HEIGHT"   # write down
old_cli getblockhash "$HEIGHT"  # write down; the hash at this height, the producer may have mined on meanwhile
sha256sum "$OLD_BIN"/*          # write down
test ! -e "$NEW" && echo free   # free
systemctl is-enabled "${OLD_UNITS[@]}"; systemctl is-active "${OLD_UNITS[@]}"   # write down; enabled, active
systemctl show -p Id,Type,Restart,KillMode,TimeoutStopUSec "${OLD_UNITS[@]}"    # write down
date -u                         # the clock is right
df -h /var/lib
```

The waits of the later sections use these helpers. A new shell needs both blocks above, this one, `APP` (section 4) and
`new_cli` (section 5) again.

```bash
wait_for() { # SECONDS WHAT COMMAND...: repeats COMMAND once a second until it succeeds
  local end=$((SECONDS + $1)) what="$2"
  shift 2
  until "$@" >/dev/null 2>&1; do
    if ((SECONDS >= end)); then echo "TIMEOUT: $what"; return 1; fi
    sleep 1
  done
  echo "ok: $what"
}
node_up() { "$1" -rpcwait -rpcwaittimeout=10 -rpcclienttimeout=10 getblockcount; }   # old_cli or new_cli
node_gone() { # DATADIR: succeeds when no bitcoind of this data directory runs; else shows it, or why it cannot tell
  local dir="${1:?data directory}" list line status=0
  list="$(pgrep -af '^([^ ]*/)?bitcoind( |$)')" || status=$?
  if ((status == 1)); then return 0; fi   # only 1 means that no process matches
  if ((status != 0)); then echo "cannot tell: pgrep ended with exit status $status"; return 1; fi
  while IFS= read -r line; do
    case "$line " in
      *" -datadir=$dir "*) echo "$line"; return 1 ;;
      *" -datadir="*) ;;                      # the node of another directory
      *) echo "$line"; return 1 ;;            # names no directory, so it can be the one meant
    esac
  done <<<"$list"
}
end_node() { # DATADIR: a clean shutdown (SIGTERM) of the bitcoind of exactly this data directory, and of no other process
  local dir="${1:?data directory}" pid args
  while read -r pid args; do
    case " $args " in
      *" -datadir=$dir "*) echo "ending $pid $args"; kill "$pid" ;;
    esac
  done < <(pgrep -af '^([^ ]*/)?bitcoind( |$)')
}
stop_units() { # UNIT...: disables and stops one after the other, and waits at most 11 minutes for each
  local unit
  for unit in "$@"; do
    timeout 660 systemctl disable --now "$unit" || echo "NOT STOPPED: $unit, exit status $?"
  done
}
units_ended() { # UNIT...: succeeds when each is inactive or failed; else shows the others with their state
  local unit state status=0
  for unit in "$@"; do
    state="$(timeout 10 systemctl is-active "$unit")"
    case "$state" in
      inactive | failed) ;;
      *) echo "$unit: ${state:-no answer}"; status=1 ;;
    esac
  done
  return "$status"
}
```

Never end a node with `new_cli stop` or `old_cli stop`: both nodes have the same RPC port and logins, so the call reaches
whichever node runs, also the old one. `end_node` signals only a process that names the data directory in its line; it
prints each one and prints nothing when there is none.

Compare the data directory of the old node first, while it runs; the waits for its end find it only by this text:

```bash
pgrep -af '^([^ ]*/)?bitcoind( |$)'   # every bitcoind of the host; write down
node_gone "$OLD_NODE"                 # shows the line of the old node
```

When the second command shows nothing, or the line of another node, set `OLD_NODE` to exactly what stands behind
`-datadir=` in the line of the old node and repeat it. A `bitcoind` without `-datadir=` in its line counts for every
directory. When that is not the old node, a wait for an end cannot say `ok` while it runs: leave it alone, and take the end
of the node meant from the list of the first command instead.

What the helpers rely on, in Bitcoin Core 31.3:

- `bitcoind -daemon` returns before the node answers RPC; a call right after it fails. `-daemonwait` returns only when the
  start is complete (exit status 0) or has failed (1), and has no time limit; section 5 sets one with `timeout`.
- `bitcoin-cli -rpcwait` repeats a call while the node cannot be reached or still loads, without a limit unless
  `-rpcwaittimeout` sets one. It does not repeat a refused login, which can happen for a moment while the node starts;
  `wait_for` does. One try of `node_up` can take about 20 seconds (10 for the connection, 10 for the answer), so a wait can
  end that much after its bound.
- `bitcoin-cli stop` returns when the shutdown begins, not when it is finished. While it ends the node has another process
  name, so `pgrep bitcoind` already finds nothing; `node_gone` looks at the command line. `wait_for` hides what it prints:
  after a `TIMEOUT` call `node_gone` alone with the same directory. It shows the process with its ID, or that `pgrep`
  failed; then nothing is known about the node, so do not go on before `pgrep` works.

- `systemctl disable --now` has no time limit of its own: it waits as long as the unit's `TimeoutStopSec`, without end when
  that is `infinity` (`TimeoutStopUSec=infinity` in the list above). `stop_units` therefore ends the command after 11
  minutes, longer than the 10 minutes of the new node's unit (section 5). That ends only the waiting: the unit is disabled
  and systemd goes on with the stop.

Also write down the commit of the release that runs now, the unit files or start commands of each service, the
`WAYSTONE_*` settings of the producer (`WAYSTONE_SUBMIT_TOKEN_FILE`, `WAYSTONE_BLOCK_INTERVAL_S`), and keep a copy of all
of them. Section 9 needs them.

## 4. Prepare the new directories, the old services keep running

```bash
sha256sum -c waystone-v3.tar.gz.sha256                                    # OK
install -d -m 0755 "$NEW" "$NEW/release"
tar -C "$NEW/release" -xzf waystone-v3.tar.gz && chown -R root:root "$NEW/release"
install -d -m 0700 -o waystone-explorer "$NEW/node"
install -d -m 0700 -o waystone-electrs "$NEW/electrs" "$NEW/electrs/db" "$NEW/electrs/daemon" \
  "$NEW/electrs/daemon/regtest" "$NEW/electrs/daemon/regtest/blocks"
install -d -m 0700 -o waystone-producer "$NEW/producer"
# The logins stay the same, so every client keeps its password. The queue is not copied: it belongs to the old chain.
install -m 0600 -o waystone-explorer "$OLD_NODE/bitcoin.conf" "$NEW/node/bitcoin.conf"
install -m 0600 -o waystone-electrs "$OLD_ELECTRS/daemon/regtest/.cookie" "$NEW/electrs/daemon/regtest/.cookie"
install -m 0600 -o waystone-producer "$OLD_PRODUCER/rpc.json" "$NEW/producer/rpc.json"
```

The status service and the producer now also ask for the genesis hash, so the methods each login may call are written
again from the release:

```bash
APP="$NEW/release/waystone-site/app"
for name in electrs backend producer status; do
  list="$(node --input-type=module -e "import { RPC_WHITELIST } from '$APP/site/lib/network.mjs'; console.log(RPC_WHITELIST['$name'].join(','))")"
  sed -i "s|^rpcwhitelist=$name:.*|rpcwhitelist=$name:$list|" "$NEW/node/bitcoin.conf"
done
grep -E '^rpcwhitelist=' "$NEW/node/bitcoin.conf"      # status: getblockchaininfo,getblockhash,getnetworkinfo,getmempoolinfo
grep -nE 'datadir|blocksdir|walletdir|reindex|includeconf|(^|\.)(settings|debuglogfile|pid|rpccookiefile)[[:space:]]*=' \
  "$NEW/node/bitcoin.conf" || echo none                # none
```

A path in that file would lead the new node to the old directories; remove such a line from the new file only.

The login of the wallet-api sync is not one of these four; its line was copied unchanged. wallet-api now identifies the
network with `getblockchaininfo` and `getblockhash`; without either it stays unavailable on the right node too. Check the
line (it holds method names, no password):

```bash
for method in getblockchaininfo getblockhash getblockcount getblock scantxoutset; do
  grep -qE "^rpcwhitelist=$SYNC_LOGIN:(.*,)?$method(,|\$)" "$NEW/node/bitcoin.conf" && echo "ok $method" || echo "MISSING $method"
done                                                                                          # five times ok
grep -E "^rpcwhitelist=$SYNC_LOGIN:.*(generate|submitblock)" "$NEW/node/bitcoin.conf" || echo none    # none: it cannot mine
```

Add a missing method to that line of the new file only. When every method is missing, `SYNC_LOGIN` is wrong or the login
has no line at all; a login without a line may call everything, so give it one with exactly these five methods.

## 5. Switch the node

Stop the old services in this order: producer, status service, explorer backend, electrs, node. Disable them as well: a
unit that stays enabled starts again at the next boot, takes the ports and runs the old chain next to or instead of the
new one. The unit files stay for the way back. nginx may stay up; its API answers errors until section 6 is done.

```bash
stop_units "${OLD_UNITS[@]}"             # no NOT STOPPED; see below for exit status 124
wait_for 120 "the old units have ended" units_ended "${OLD_UNITS[@]}"   # ok
systemctl is-enabled "${OLD_UNITS[@]}"   # disabled, for each
systemctl is-active "${OLD_UNITS[@]}"    # inactive (or failed), for each; not active, activating or deactivating
systemctl show -p Id,Result "${OLD_UNITS[@]}"   # success; see below for timeout
wait_for 120 "the old node has ended" node_gone "$OLD_NODE"   # ok
```

`systemctl disable --now` waits until the processes of the unit have ended, but only as long as the unit's
`TimeoutStopSec` (section 3; 90 seconds unless set). Then systemd kills them, and the command still ends without an error:
the unit is `failed` with `Result=timeout`. For the old node that is no reason to go back. It could not write everything
before its end and reads the missing part again at its next start, so that start can take longer (section 9). Do not
stop a node that a unit runs with `bitcoin-cli stop`: with `Restart=always` systemd starts it again.

`NOT STOPPED` with exit status 124 means that the unit has not ended after 11 minutes, which needs a longer
`TimeoutStopSec` or `infinity`. Its stop is still pending: `systemctl list-jobs` shows it, and
`units_ended "${OLD_UNITS[@]}"` shows the unit as `deactivating`. The process has its signal already; read its log, never
use `kill -9`, and repeat the wait for the units while it works. Until that says `ok` start neither the new node nor, for
the way back, this unit: a start would wait for the same stop. Another exit status means that systemd refused; the message
above it says why, for example a wrong name in `OLD_UNITS`.

`TIMEOUT` of the last wait, after the `ok` of the units, means that the old node still runs: no unit in `OLD_UNITS` started it, or a unit started it again. Do not
start the new node then, it needs the same ports. Find the process with `node_gone "$OLD_NODE"` and compare its line with
the one written down in section 3, take it out of its start as below, end it with `kill <pid>` (a clean shutdown; never
`kill -9`) and repeat the wait.

`static` or `indirect` instead of `disabled` means that another unit or a timer starts it: disable that one too. A service
that no systemd unit starts (cron, a script at boot) is taken out of its start the same way; write down what you changed.

Start the new node with the flags of the old unit, but with the new program and the new directory, and without any other
flag that names a path of the old installation. Before it creates or writes anything the node checks every path it will
really use, whichever of the command line, `bitcoin.conf` and `settings.json` sets it. It writes only to `regtest` in its
data directory and ends with an error such as `holds a chain without version 3` when that directory, or one above it,
belongs to another chain, or `is not the default` when an option names another path; then correct the path and
leave the old directory as it is. It also refuses every link and every foreign file or directory in `regtest`, so put
`$NEW` itself on the disk that has room. The flags of this network are:

```bash
timeout -k 10 120 \
  runuser -u waystone-explorer -- "$NEW/release/waystone-explorer/bin/bitcoind" -regtest -datadir="$NEW/node" \
  -waystoneexperimental=1 -txindex=1 -listen=1 -bind=127.0.0.1:18444 -listenonion=0 -discover=0 -connect=0 -dnsseed=0 \
  -fixedseeds=0 -natpmp=0 -server=1 -rpcbind=127.0.0.1 -rpcallowip=127.0.0.1 -rpcport="$RPC_PORT" -daemonwait
echo "exit status $?"                    # 0; see below for 124 and 137
new_cli() { runuser -u waystone-explorer -- "$NEW/release/waystone-explorer/bin/bitcoin-cli" -regtest -datadir="$NEW/node" -rpcport="$RPC_PORT" "$@"; }
wait_for 60 "the new node answers" node_up new_cli   # ok
new_cli getblockchaininfo
new_cli getblockhash 0
new_cli getblockcount
```

With an empty directory the start takes seconds. Exit status 1 means that the node did not start and no longer runs; the
reason is on the terminal or in `$NEW/node/regtest/debug.log`. `TIMEOUT` after exit status 0 means that `new_cli` does not
reach this node: compare `RPC_PORT` and the data directory.

Exit status 124 or 137 means that the start was not complete after two minutes. `timeout` then ended only the command that
waited; the node itself is a process of its own and may still run, with the directory and the ports. What the rest of the
block shows does not count, also not an `ok`: a node that is only slow gets the stop as well and ends as soon as its start is
complete. Do not start a second one and do not go back before it has ended:

1. `node_gone "$NEW/node"` shows the process and its ID; compare the directory in its line. When it shows nothing, the node
   has ended.
2. When it still runs, end it: `end_node "$NEW/node"`; never `kill -9`, never a start with `-reindex`.
3. `wait_for 600 "the new node has ended" node_gone "$NEW/node"`. After `TIMEOUT` read `debug.log` and repeat the wait.

Only after this `ok` read in `debug.log` what took so long, and start again, with a longer bound when the node was only
slow, or go to section 9.

Expected:

- `getblockchaininfo` has `"chain": "regtest"`, `"waystone_rules_version": 3` and `"waystone_drafts"` with the four commits
  of `harness/sources.json`; `waystone_experimental` and `waystone_triple` are gone;
- `getblockhash 0` answers `4afd0e6341011a3e8157a2d3f29bda85344e8e16a7037236317e07e515b6f87a`;
- `getblockcount` answers `0`.

Make this command a new unit with a name of its own, here `waystone-v3-node`, and leave the old unit file as it is;
a drop-in would change the old unit and close the way back. In the unit leave out `timeout` and `-daemonwait`
and use `Type=exec`, so that systemd watches the node itself and does not wait for its start; set `TimeoutStopSec=600`, so
that a long shutdown is not cut off; add no `-pid` option, the node accepts only its default. Write `-datadir=` with
exactly the path that `"$NEW/node"` stands for (`echo "$NEW/node"`), without quotes and without a `/` at the end:
`node_gone` compares this text and would not find the node of the unit under another spelling. End the node started above
before the unit starts:

```bash
end_node "$NEW/node"                     # "ending …" with the line of the node started above
wait_for 120 "the node started by hand has ended" node_gone "$NEW/node" &&   # ok, only then the unit starts
  systemctl enable --now waystone-v3-node &&
  wait_for 120 "the node of the unit answers" node_up new_cli   # ok, then repeat the three checks
```

- `TIMEOUT` of the first wait: the node still writes its state and holds its directory and ports; the unit would fail. The
  end of `debug.log` shows how far it is; repeat the wait. When `node_gone "$NEW/node"` alone shows a line without
  `-datadir=` or `cannot tell`, section 9 step 1 says what that means; signal nothing then.
- `TIMEOUT` of the second: `systemctl enable --now` returns, and the unit is `active`, before the node answers. When
  `systemctl is-active waystone-v3-node` still says `active`, the node is loading: read `debug.log` and repeat the wait.
  `failed`, or `activating` with `Restart=` in the unit, means that it ended; `journalctl -u waystone-v3-node` has the
  reason, for example a flag that differs from the command above.

The services of section 6 get new units in the same way.

## 6. Switch the producer, electrs and the site

1. **Producer.** Its new unit has the new program and `PRODUCER_DIR`; every other setting, also the token file of the
   submission queue, is the one of the old unit:

   ```bash
   # run as waystone-producer
   PRODUCER_DIR="$NEW/producer" WAYSTONE_RPC_PORT="$RPC_PORT" node "$APP/site/bin/site.mjs" producer
   ```

   ```bash
   BEFORE="$(new_cli -rpcclienttimeout=10 getblockcount)"; echo "$BEFORE"   # a height; when it is empty, repeat this line
   mined() { [ "$(new_cli -rpcclienttimeout=10 getblockcount)" -gt "$BEFORE" ]; }
   systemctl enable --now waystone-v3-producer
   wait_for 60 "the producer answers" curl -sf -m 5 http://127.0.0.1:4082/health   # ok
   wait_for 120 "the first block" mined    # ok; at least four times WAYSTONE_BLOCK_INTERVAL_S
   curl -s http://127.0.0.1:4082/health    # "ok":true, "lastError":null, "blocks" at least 1
   new_cli getblockcount                   # grows by one per interval
   cat "$NEW/producer/genesis"             # 4afd0e6341011a3e8157a2d3f29bda85344e8e16a7037236317e07e515b6f87a
   ```

   The producer mines its first block one interval after its start, not at once; until then `blocks` is 0. `TIMEOUT` of the
   first wait: the producer has ended or not started, its log says why (see below). `TIMEOUT` of the second: `lastError`
   in `/health` and the log name the reason; with `lastError` null compare the interval with the bound.

   The first start writes the genesis hash into the file `genesis` of its `PRODUCER_DIR`, and every start checks it, with
   and without the submission queue. With a directory of another chain, or one without that file that already holds
   `queue.json`, `fund-request.json` or `fund-last.json`, the producer ends at once, mines nothing and changes nothing:
   `<directory>: the directory of a producer of another chain; start the producer with a new, empty PRODUCER_DIR`.
   Correct `PRODUCER_DIR` in the unit then; do not delete the old files and do not write `genesis` by hand. (Empty means
   no state: `rpc.json` is there from section 4.) With an old node the producer runs but mines nothing, and its log says
   `wrong node: …`.

2. **electrs.** Same flags as before, with `--daemon-dir "$NEW/electrs/daemon" --db-dir "$NEW/electrs/db"`. The old
   database belongs to the old chain and stays where it is.

   ```bash
   at_tip() { [ "$(curl -sf -m 5 http://127.0.0.1:3003/blocks/tip/height)" -ge "$(new_cli -rpcclienttimeout=10 getblockcount)" ]; }
   systemctl enable --now waystone-v3-electrs
   wait_for 300 "electrs has the node's height" at_tip   # ok
   curl -s http://127.0.0.1:3003/block-height/0      # 4afd0e6341011a3e8157a2d3f29bda85344e8e16a7037236317e07e515b6f87a
   curl -s http://127.0.0.1:3003/blocks/tip/height   # the node's height, or one less just after a block
   ```

   electrs answers only after its first indexing. `TIMEOUT` while the unit is `active` and its log goes on: repeat the
   wait. A unit that has ended, or a log that repeats the same error, is a failure: check the login file and the paths.

3. **Explorer and pages.** The backend runs from `$NEW/release/waystone-explorer/mempool/backend` with its unchanged
   configuration. If that has `CACHE_ENABLED` true, use a copy of it with a new `CACHE_DIR`: a cache of the old chain
   would show old blocks. The status service runs from `$APP` with its unchanged `STATUS_DIR`. nginx gets
   `$NEW/release/waystone-explorer/mempool/frontend/dist/mempool/browser` as the root of the explorer and
   `$NEW/release/waystone-site/www` as the root of the pages; test the configuration, then reload.

   ```bash
   # served PATH: the public site answers with the file of the release
   served() { [ "$(curl -sf -m 10 "https://waystone.info$1" | sha256sum)" = "$(sha256sum <"$NEW/release/waystone-site/www$1")" ]; }
   systemctl enable --now waystone-v3-backend waystone-v3-status
   nginx -t && systemctl reload nginx
   wait_for 120 "every service is ok" curl -sf -m 10 https://waystone.info/status.json    # ok
   wait_for 60 "the new pages" served /node/waystone-experimental-v31.3.patch             # ok
   wait_for 60 "the new licences" served /licenses/waystone-branding-v3.3.2.patch         # ok
   curl -s https://waystone.info/status.json
   curl -s https://waystone.info/api/block-height/0
   curl -s https://waystone.info/node/waystone-experimental-v31.3.patch | sha256sum       # section 1
   curl -s https://waystone.info/licenses/waystone-branding-v3.3.2.patch | sha256sum      # section 1
   ```

   `status.json` answers with HTTP status 503 until the node, electrs, the backend and the producer are all in order, which
   takes a moment after the start of the last one. After `TIMEOUT` of the first wait the plain `curl -s` shows which
   service is missing; read the log of that one. A reload of nginx returns before the new configuration serves every
   request; `TIMEOUT` of the other two means that nginx still has the old root or that a cache in front of it answers.

   Expected: `status.json` has `"ok":true`, `"rulesVersion":3` and the genesis hash; the second answers the genesis hash;
   `/network/` names the "Waystone test network v3".

The page that defines the rules of the new chain is served too, with the commit of each draft, and so is its form for
machines, which other repositories link to. With 0, or another hash, the web server answers with the explorer: give it the
four locations of `/standard` from `harness/site/nginx.conf.in`.

```bash
curl -s https://waystone.info/standard/ | grep -c 'e656aaba7c9838165a531de302e754f3c4307cac'   # 1 or more
curl -s https://waystone.info/standard/sources.json | sha256sum   # equal to `sha256sum harness/sources.json` in the clone of section 2
curl -s https://waystone.info/standard/build.json                 # the same "sha256", and "commit" is that of section 1
```

The old chain is untouched, and a reboot starts the new services only:

```bash
du -sh "$OLD_NODE" "$OLD_ELECTRS" "$OLD_PRODUCER"   # still there
systemctl is-enabled "${OLD_UNITS[@]}"              # disabled, for each
systemctl is-enabled "${NEW_UNITS[@]}"              # enabled, for each
```

## 7. Fund the grant reserve of wallet-api

The new chain has no coin of the old one, so the reserve that pays the welcome grants starts empty. Its address comes
from the key of the sync service and does not change with the chain (both use `bcrt1q…`). The sync service logs it at
every start: `waystone welcome grant reserve` with `address`. Take it from there; no key is needed or shown.

```bash
RESERVE=bcrt1q...                                    # from the log of the sync service
PRODUCER_DIR="$NEW/producer" WAYSTONE_RPC_PORT="$RPC_PORT" node "$APP/site/bin/site.mjs" fund "$RESERVE"   # as root
handled() { ! test -e "$NEW/producer/fund-request.json"; }
wait_for 120 "the producer has handled the request" handled   # ok; at least four times the block interval
cat "$NEW/producer/fund-last.json"                   # address, blockhash, height, matureAtHeight
```

`TIMEOUT` means that the request still waits for a block, not that it is lost: do not repeat the command and do not delete
the file; look at `lastError` in the producer's `/health` and repeat the wait. After `ok` the file must show the reserve
address and a height above that of the request before; the file missing or unchanged means that the producer dropped the
request, and its log says why.

Expected: `funding request for bcrt1q…: the next producer block pays its coinbase of 5000000000 sats there; …`. An error
such as `the coinbase of block N pays 0 sats (no subsidy left)` or `wrong node: …` requests nothing; stop there. `no
producer of this network has started with it` means a wrong `PRODUCER_DIR` or a producer that has not run yet.

One coinbase pays more than 400,000 grants of 10,000 sats and 1,000 sats of fee. The sync service signs up to five
grants at once, each from its own coin, so repeat the command until the reserve has five coinbases, each after the one
before is in `fund-last.json` (a second pending request is refused). A coinbase can be spent after 100 blocks, about 50
minutes at 30 s per block:

```bash
new_cli scantxoutset start "[\"addr($RESERVE)\"]"    # success true, 5 unspents, total_amount 250.00000000
```

`Scan already in progress` means that another scan runs at this moment, for example one of the sync service; repeat the
command.

## 8. wallet-api, then the app

1. wallet-api with generation 3 and its migration reaches DEV through its normal release. Its settings stay: the same
   RPC port, login file, queue port and token file. Expected: the log of the sync service names the reserve address and
   no `unavailable`; the live routes answer with `"rulesVersion":3`. Entries from before the switch of the node or from
   the start of the service do not count, only the newest state. When it is still `unavailable` ten minutes after the
   start although the three checks of section 5 hold, look at the login and its methods (section 4) and at the settings of
   wallet-api; it signs nothing meanwhile, and the node and the site need not go back.
2. The app with generation 3 follows through its normal release. Expected: a new wallet shows a `bcrt1z…` address and,
   after a block, a confirmed grant of 10,000 sats; the explorer shows the grant; a payment of that wallet is mined and
   its page shows key type `0x43` with three signatures and "not verified by the explorer". No grant can be paid before
   the node has reached `matureAtHeight` of the first coinbase of section 7; test the grant after that.

An account of generation 2 gets a new address. Its old coins stay on the old chain and are not carried over.

## 9. The way back

Possible at every point: of the old installation sections 4 to 8 changed only which units start and the roots of nginx.

1. Stop and disable producer, status service, explorer backend, electrs and node of the new chain, as far as they exist.
   Keep `$NEW`; it is evidence.

   ```bash
   stop_units "${NEW_UNITS[@]}"             # NOT STOPPED only for a unit that does not exist; 124: see section 5
   wait_for 120 "the new units have ended" units_ended "${NEW_UNITS[@]}"   # ok, only then go on
   systemctl is-enabled "${NEW_UNITS[@]}"   # disabled, for each unit that exists
   systemctl is-active "${NEW_UNITS[@]}"    # inactive (or failed), for each
   pgrep -af '^([^ ]*/)?bitcoind( |$)'      # which node runs: see -datadir= in its line; nothing when none runs
   end_node "$NEW/node"                     # ends a new node that was started by hand, and no other node
   wait_for 600 "the new node has ended" node_gone "$NEW/node"   # ok, only then go on
   node_gone "$OLD_NODE"                    # shows nothing, or an old node that still runs
   ```

   `TIMEOUT` of the first wait: a unit still ends, or systemd does not answer; `units_ended "${NEW_UNITS[@]}"` shows which.
   Read its log and repeat the wait; section 5 says what a pending stop means.

   `TIMEOUT` of the second wait means that it is not established that no new node runs. Do not start an old unit then. `node_gone "$NEW/node"`
   alone shows which case it is:

   - a line with `-datadir=` and the path of `$NEW/node`: the new node still runs and holds the ports. When its `debug.log`
     shows no shutdown, call `end_node "$NEW/node"` again, never `kill -9`; then repeat the wait.
   - a line without `-datadir=`: a process that is not identified. Never signal it, it can be the old node. Compare it with
     the list written down in section 3, and see there how to go on.
   - `cannot tell`: `pgrep` failed and nothing is known about any node. Signal nothing; repeat the wait when `pgrep` works.

   A line of the last command is the old node, not a new one. Do not stop it; step 2 leaves it as it is when its unit runs
   it and it answers, and otherwise waits for its end.

2. Enable and start the old units, unchanged: first the node alone, and the others (producer, electrs, backend, status
   service) only when it answers. Undo what section 5 changed besides (a timer, cron). Give nginx its old roots and
   reload.

   ```bash
   # the names of OLD_UNITS; no new node runs, and the old node has ended or its unit runs it and it answers
   old_runs() { timeout 10 systemctl is-active --quiet waystone-node && node_up old_cli; }   # it was never stopped
   old_ready() { node_gone "$NEW/node" && { node_gone "$OLD_NODE" || old_runs; }; }
   wait_for 600 "no new node, and the old one has ended or was never stopped" old_ready &&   # ok, only then its unit starts
     systemctl enable --now waystone-node &&
     wait_for 600 "the old node answers" node_up old_cli &&   # ok
     systemctl is-active waystone-node &&                     # active, only then the others start
     for unit in waystone-producer waystone-electrs waystone-backend waystone-status; do
       systemctl enable --now "$unit"
     done
   ```

   `TIMEOUT` of the first wait: the old unit was not started, because a unit that starts next to another node fails and with
   `Restart=no` stays stopped. First call `node_gone "$NEW/node"`: when it shows anything, go back to the `TIMEOUT` of step 1.
   A line without `-datadir=` that section 3 identified as the old node never gives an `ok`: when its unit is `active` and
   `node_up old_cli` answers, it was never stopped, so run the commands behind this wait without it.
   Otherwise look at the old node with `node_gone "$OLD_NODE"` and at the end of its `debug.log`. While it loads its chain or shuts down, repeat the block. When it does neither and its unit is not `active`, something
   else started it: end it as in section 5, then repeat the block.

   Anything but `active` after the `ok` of the second wait: the node that answers is not the one of the unit. The other
   services were not started; find the node with the `pgrep` of step 1 and see what started it.

   ```bash
   old_site() { [ "$(curl -sf -m 10 https://waystone.info/api/block-height/0)" = 0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206 ]; }
   wait_for 300 "the old site answers" old_site    # ok, after the reload of nginx
   systemctl is-enabled "${OLD_UNITS[@]}"   # as written down in section 3
   systemctl is-active "${OLD_UNITS[@]}"    # active, for each
   ```

   `TIMEOUT` of the old node: when its unit is `active` or `activating` it may still load its chain, longer than usual if
   section 5 showed `Result=timeout`. Read its `debug.log`; while that goes on, repeat the block, and neither restart the
   node nor start it with `-reindex`. When the unit is `inactive` or `failed`, the node has ended: repeat the block once, and
   when it ends again, `journalctl -u waystone-node` has the reason; the other services stay stopped. `TIMEOUT` of
   the site: electrs answers only after it has caught up; read the logs of electrs and of the backend and check the
   configuration of nginx.

3. Check the old chain, after the `ok` of the old node:

   ```bash
   old_cli getblockhash 0                         # 0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206
   old_cli getblockhash <height of section 3>     # the block hash written down in section 3
   ```

4. wallet-api of generation 3 answers "unavailable" on the old node and changes nothing. To use the old chain again,
   wallet-api and the app go back to their former releases as well.

Never start the new node on the old data directory or the old node on the new one. The new node marks its data
directory with the file `regtest/waystone_rules_version`. It checks the directory at every start, before it writes
anything, and refuses one that holds a chain without that file or with another version in it, also with `-reindex`. The
old node has no such check.
