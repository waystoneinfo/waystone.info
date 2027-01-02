# waystone.info

[Explore the Waystone test network](https://waystone.info/). Test coins have no monetary value. This repository alone defines the standard of the network, on [waystone.info/standard/](https://waystone.info/standard/) and for machines in [harness/sources.json](harness/sources.json), served at <https://waystone.info/standard/sources.json>. Both addresses answer once the [rollout](docs/rollout-bip-drafts.md) is done. Wallets and services follow that definition.

The network is publicly deployed at <https://waystone.info/>. This repository describes its third generation, the Waystone test network v3, which the site serves once the [rollout](docs/rollout-bip-drafts.md) is done on its host; the site's own [network page](https://waystone.info/network/) names the generation that runs now. Version 3 is a regtest chain with its own genesis block whose nodes enforce the published BIP drafts for Waystone (P2MR), Wayscript, secp521r1 Schnorr signatures and SHRINCS. [harness/sources.json](harness/sources.json) pins the exact version of each draft. The drafts are not active on Bitcoin and may still change.
This repository contains the public website, the explorer changes, the patch of the node and a harness that runs the whole network on one machine. The explorer builds from [mempool v3.3.2](https://github.com/mempool/mempool/tree/9b75f724f8002fdb78d6e6e5ba004cc75b06bf51) with the [Waystone patch and assets](harness/explorer). All search requests go to the same site's public APIs. The wallet is a separate client.

## Development

Use Node.js 24, Git and a disposable Linux machine for the build. Run `npm ci`, then `npm test` for the site and `npm run test:explorer` for the patched TypeScript. `npm run test:browser` builds the Angular frontend and exercises it in Chromium. The browser tests use local responses. They never broadcast transactions. Source and dependency downloads require network access.

For a local network follow the [site guide](harness/site/README.md). The [node scenario](harness/regtest-node/README.md) is optional. Keep administrative interfaces private. The site has no faucet. The DFX wallet can give test coins to signed-in accounts under its own limits.

## Source and licenses

The first version of the website, node patch and explorer modifications came from [DFXswiss/packages at 1d96ad8](https://github.com/DFXswiss/packages/tree/1d96ad8fe187feb987eed6d58d37cd2336be124e/packages/waystone/harness). The local test fixture in `harness/fixtures` retains public spends and negative examples from the corresponding test vectors. This project does not include wallet keys, accounts or deployment credentials.

The site retains its [MIT copyright notice](LICENSE). The modified Mempool explorer is licensed under [AGPL-3.0](https://github.com/mempool/mempool/blob/v3.3.2/LICENSE). See [source and licenses](harness/site/LICENSES.md) for the complete list of upstream projects, versions and modifications.
