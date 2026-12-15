# Dependency licences

Generated 2026-12-15 from `pnpm licenses list --json` (all packages in the lockfile, including dev tools and transitive dependencies). Regenerate it when dependencies change and review any new licence before merging.

Policy: permissive licences (MIT, ISC, BSD, Apache-2.0, 0BSD, BlueOak-1.0.0, CC0) are accepted. Copyleft (GPL, AGPL, LGPL) is not accepted in anything shipped. Weak copyleft (MPL-2.0) is accepted only as listed under Exceptions.

## Summary by licence

| Licence | Packages |
| --- | --- |
| MIT | 769 |
| Apache-2.0 | 113 |
| ISC | 45 |
| BSD-3-Clause | 29 |
| BSD-2-Clause | 13 |
| BlueOak-1.0.0 | 12 |
| MPL-2.0 | 2 |
| Python-2.0 | 1 |
| CC-BY-4.0 | 1 |
| public domain | 1 |
| CC0-1.0 | 1 |
| (BSD-2-Clause OR MIT OR Apache-2.0) | 1 |
| 0BSD | 1 |
| (MIT OR CC0-1.0) | 1 |
| BSD | 1 |
| Unknown | 1 |

## Exceptions and notes

| Package | Licence | Where | Decision |
| --- | --- | --- | --- |
| `axe-core` 4.14.1, `@axe-core/playwright` 4.14.1 | MPL-2.0 | Test-only (devDependency of `apps/web`, used by Playwright accessibility tests) | **Accepted exception.** MPL-2.0 is file-level copyleft; we use the packages unmodified, never bundle them into the shipped app, and never modify their files. Revisit if they are ever shipped or patched. |
| `valid-url` 1.0.9 | None declared in `package.json` metadata | Transitive, via `firebase-tools` (dev tool only, not shipped) | The package's `LICENSE` file is the MIT licence text (Copyright (c) 2013 Odysseas Tsatalos and oDesk Corporation). Treated as MIT. |
| `url-template` 2.0.8 | `BSD` (ambiguous SPDX id in metadata) | Transitive, via `googleapis-common` / `firebase-tools` (dev tool only) | The `LICENSE` file is the BSD 3-clause text (Copyright (c) 2012-2014, Bram Stein; clause 3: the author name may not be used to endorse). Treated as BSD-3-Clause; permissive, accepted. |
| `argparse` 2.0.1 | Python-2.0 | Transitive dev tooling | Permissive PSF-style licence; accepted. |
| `caniuse-lite` 1.0.30001834 | CC-BY-4.0 | Transitive (browserslist data); not shipped in our bundle | Data licence requiring attribution; accepted, attribution is this entry. |
| `deep-freeze` 0.0.1 | public domain | Transitive dev tooling | Accepted. |
| `rc` 1.2.8, `type-fest` 0.16.0 / 0.20.2, `railroad-diagrams` 1.0.0, `tslib` 2.9.1 | multi-licence or CC0 / 0BSD | Transitive | Permissive options available; accepted. |

## Direct dependencies

| Package | Declared | Section | Licence |
| --- | --- | --- | --- |
| `@ampproject/remapping` | ^2.3.0 | devDependencies | Apache-2.0 |
| `@angular-eslint/template-parser` | ^13.5.0 | devDependencies | ? |
| `@antfu/install-pkg` | ^1.1.0 | devDependencies | ? |
| `@arethetypeswrong/cli` | ^0.18.0 | devDependencies | ? |
| `@axe-core/playwright` | 4.14.1 | devDependencies | MPL-2.0 |
| `@babel/core` | ^7.4.3 | devDependencies | MIT |
| `@babel/plugin-transform-typescript` | ^7.12.17 | devDependencies | ? |
| `@babel/preset-env` | ^7.4.3 | devDependencies | MIT |
| `@cypress/webpack-preprocessor` | ^6.0.2 | devDependencies | ? |
| `@dprint/formatter` | ^0.4.1 | devDependencies | ? |
| `@dprint/typescript` | 0.93.4 | devDependencies | ? |
| `@edge-runtime/vm` | ^5.0.0 | devDependencies | ? |
| `@esfx/canceltoken` | ^1.0.0 | devDependencies | ? |
| `@eslint-community/eslint-utils` | ^4.8.0 | dependencies | MIT |
| `@eslint-community/regexpp` | ^4.12.1 | dependencies | MIT |
| `@eslint/config-array` | ^0.21.2 | dependencies | Apache-2.0 |
| `@eslint/config-helpers` | ^0.4.2 | dependencies | Apache-2.0 |
| `@eslint/core` | ^0.17.0 | dependencies | Apache-2.0 |
| `@eslint/eslintrc` | ^3.3.6 | dependencies | MIT |
| `@eslint/import-test-order-redirect-scoped` | file:./tests/files/order-redirect-scoped | devDependencies | ? |
| `@eslint/js` | 9.39.5 | dependencies | MIT |
| `@eslint/json` | ^0.13.2 | devDependencies | ? |
| `@eslint/plugin-kit` | ^0.4.1 | dependencies | Apache-2.0 |
| `@firebase/rules-unit-testing` | 5.0.2 | devDependencies | Apache-2.0 |
| `@humanfs/node` | ^0.16.6 | dependencies | Apache-2.0 |
| `@humanwhocodes/module-importer` | ^1.0.1 | dependencies | Apache-2.0 |
| `@humanwhocodes/retry` | ^0.4.2 | dependencies | Apache-2.0 |
| `@ljharb/tsconfig` | ^0.3.2 | devDependencies | ? |
| `@octokit/rest` | ^21.1.1 | devDependencies | ? |
| `@playwright/test` | 1.65.1 | devDependencies | Apache-2.0 |
| `@rollup/plugin-babel` | ^6.0.3 | devDependencies | MIT |
| `@rollup/plugin-replace` | ^6.0.3 | devDependencies | MIT |
| `@rollup/plugin-typescript` | ^12.1.1 | devDependencies | ? |
| `@rtsao/scc` | ^1.1.0 | dependencies | MIT |
| `@sinonjs/fake-timers` | 14.0.0 | devDependencies | ? |
| `@test-scope/some-module` | file:./tests/files/symlinked-module | devDependencies | ? |
| `@trunkio/launcher` | ^1.3.4 | devDependencies | ? |
| `@types/chai` | ^4.3.20 | devDependencies | MIT |
| `@types/debug` | ^4.1.12 | devDependencies | ? |
| `@types/diff` | ^7.0.1 | devDependencies | ? |
| `@types/eslint` | ^8.56.12 | devDependencies | ? |
| `@types/esquery` | ^1.5.4 | devDependencies | ? |
| `@types/estree` | ^1.0.6 | dependencies | MIT |
| `@types/estree-jsx` | ^0.0.1 | devDependencies | ? |
| `@types/istanbul-lib-coverage` | ^2.0.6 | devDependencies | ? |
| `@types/istanbul-reports` | ^3.0.4 | devDependencies | ? |
| `@types/jest` | ^29.2.4 | devDependencies | ? |
| `@types/jsdom` | ^21.1.7 | devDependencies | ? |
| `@types/mime` | ^4.0.0 | devDependencies | MIT |
| `@types/minimist` | ^1.2.5 | devDependencies | ? |
| `@types/mocha` | ^10.0.10 | devDependencies | ? |
| `@types/ms` | ^0.7.34 | devDependencies | MIT |
| `@types/node` | ^22.13.14 | devDependencies | MIT |
| `@types/picomatch` | ^4.0.0 | devDependencies | ? |
| `@types/prompts` | ^2.4.9 | devDependencies | ? |
| `@types/react` | 18.3.32 | devDependencies | MIT |
| `@types/react-dom` | 18.3.7 | devDependencies | MIT |
| `@types/sinonjs__fake-timers` | ^8.1.5 | devDependencies | ? |
| `@types/source-map-support` | ^0.5.10 | devDependencies | ? |
| `@types/which` | ^3.0.4 | devDependencies | ? |
| `@typescript-eslint/eslint-plugin` | 8.74.0 | dependencies | MIT |
| `@typescript-eslint/parser` | ^8.4.0 | devDependencies | MIT |
| `@typescript-eslint/rule-tester` | ^8.24.1 | devDependencies | ? |
| `@typescript-eslint/type-utils` | ^8.24.1 | devDependencies | MIT |
| `@typescript-eslint/typescript-estree` | 8.74.0 | dependencies | MIT |
| `@typescript-eslint/utils` | ^8.24.1 | devDependencies | MIT |
| `@typescript/native` | npm:typescript@7.1.0-dev.20261009.1 | devDependencies | ? |
| `@vitejs/plugin-react` | 5.2.0 | devDependencies | MIT |
| `@vitest/coverage-v8` | ^5.0.3 | devDependencies | MIT |
| `@vitest/eslint-plugin` | ^1.6.27 | devDependencies | ? |
| `@vitest/expect` | 3.2.7 | dependencies | MIT |
| `@vitest/mocker` | 3.2.7 | dependencies | MIT |
| `@vitest/pretty-format` | ^3.2.7 | dependencies | MIT |
| `@vitest/runner` | 3.2.7 | dependencies | MIT |
| `@vitest/snapshot` | 3.2.7 | dependencies | MIT |
| `@vitest/spy` | 3.2.7 | dependencies | MIT |
| `@vitest/utils` | 3.2.7 | dependencies | MIT |
| `acorn-walk` | ^8.3.4 | devDependencies | ? |
| `ajv` | ^6.14.0 | dependencies | MIT |
| `array-includes` | ^3.1.9 | dependencies | MIT |
| `array.prototype.findlastindex` | ^1.2.6 | dependencies | MIT |
| `array.prototype.flat` | ^1.3.3 | dependencies | MIT |
| `array.prototype.flatmap` | ^1.3.3 | dependencies | MIT |
| `azure-devops-node-api` | ^14.1.0 | devDependencies | ? |
| `babel-cli` | ^6.26.0 | devDependencies | ? |
| `babel-core` | ^6.26.3 | devDependencies | ? |
| `babel-eslint` | =8.0.3 || ^8.2.6 | devDependencies | ? |
| `babel-jest` | ^29.0.1 | devDependencies | ? |
| `babel-loader` | ^8.0.5 | devDependencies | ? |
| `babel-plugin-istanbul` | ^4.1.6 | devDependencies | ? |
| `babel-plugin-module-resolver` | ^2.7.1 | devDependencies | ? |
| `babel-preset-airbnb` | ^2.6.0 | devDependencies | ? |
| `babel-preset-flow` | ^6.23.0 | devDependencies | ? |
| `babel-register` | ^6.26.0 | devDependencies | ? |
| `babylon` | ^6.18.0 | devDependencies | ? |
| `birpc` | 2.4.0 | devDependencies | ? |
| `c8` | ^7.12.0 | devDependencies | ? |
| `cac` | ^6.7.14 | devDependencies | MIT |
| `chai` | ^4.0.1 | devDependencies | MIT |
| `chai-subset` | ^1.6.0 | devDependencies | ? |
| `chalk` | ^4.0.0 | dependencies | MIT |
| `cheerio` | ^0.22.0 | devDependencies | ? |
| `chokidar` | ^4.0.3 | devDependencies | MIT |
| `common-tags` | ^1.8.0 | devDependencies | MIT |
| `core-js` | ^3.1.3 | devDependencies | ? |
| `cross-env` | ^4.0.0 | devDependencies | MIT |
| `cross-spawn` | ^7.0.6 | dependencies | MIT |
| `cypress` | ^14.1.0 | devDependencies | ? |
| `debug` | ^4.3.2 | dependencies | MIT |
| `diff` | ^7.0.0 | devDependencies | ? |
| `doctrine` | ^2.1.0 | dependencies | Apache-2.0 |
| `dprint` | ^0.49.0 | devDependencies | ? |
| `ejs` | ^3.0.2 | devDependencies | Apache-2.0 |
| `esbuild` | ~0.28.0 | dependencies | MIT |
| `escape-string-regexp` | ^4.0.0 | dependencies | MIT |
| `escope` | ^3.6.0 | devDependencies | ? |
| `eslint` | file:. | devDependencies | MIT |
| `eslint-config-eslint` | file:packages/eslint-config-eslint | devDependencies | ? |
| `eslint-config-prettier` | ^10.1.8 | devDependencies | MIT |
| `eslint-doc-generator` | ^1.6.1 | devDependencies | ? |
| `eslint-formatter-autolinkable-stylish` | ^1.4.0 | devDependencies | ? |
| `eslint-import-resolver-node` | file:./resolvers/node | devDependencies | MIT |
| `eslint-import-resolver-typescript` | ^1.0.2 || ^1.1.1 | devDependencies | ? |
| `eslint-import-resolver-webpack` | file:./resolvers/webpack | devDependencies | ? |
| `eslint-import-test-order-redirect` | file:./tests/files/order-redirect | devDependencies | ? |
| `eslint-module-utils` | file:./utils | devDependencies | MIT |
| `eslint-plugin-eslint-plugin` | ^6.0.0 | devDependencies | ? |
| `eslint-plugin-expect-type` | ^0.6.0 | devDependencies | ? |
| `eslint-plugin-import` | 2.x | devDependencies | MIT |
| `eslint-plugin-jest` | ^29.16.6 | devDependencies | ? |
| `eslint-plugin-json` | ^2.1.2 | devDependencies | ? |
| `eslint-plugin-regexp` | ^2.7.0 | devDependencies | ? |
| `eslint-plugin-yml` | ^1.14.0 | devDependencies | ? |
| `eslint-release` | ^3.3.0 | devDependencies | ? |
| `eslint-rule-composer` | ^0.3.0 | devDependencies | ? |
| `eslint-scope` | ^8.4.0 | dependencies | BSD-2-Clause |
| `eslint-visitor-keys` | ^4.2.1 | dependencies | Apache-2.0 |
| `eslump` | ^3.0.0 | devDependencies | ? |
| `espree` | ^10.4.0 | dependencies | BSD-2-Clause |
| `esprima` | ^4.0.1 | devDependencies | ? |
| `esquery` | ^1.5.0 | dependencies | BSD-3-Clause |
| `esrecurse` | ^4.3.0 | dependencies | BSD-2-Clause |
| `estraverse` | ^5.2.0 | dependencies | BSD-2-Clause |
| `esutils` | ^2.0.2 | dependencies | BSD-2-Clause |
| `expect-type` | ^1.2.1 | dependencies | Apache-2.0 |
| `fast-check` | ^2.12.0 | devDependencies | ? |
| `fast-deep-equal` | ^3.1.3 | dependencies | MIT |
| `fast-glob` | ^3.2.11 | devDependencies | ? |
| `fast-xml-parser` | ^4.5.2 | devDependencies | MIT |
| `file-entry-cache` | ^8.0.0 | dependencies | MIT |
| `find-babel-config` | =1.2.0 | devDependencies | ? |
| `find-up` | ^5.0.0 | dependencies | MIT |
| `firebase` | 12.19.0 | devDependencies | Apache-2.0 |
| `firebase-admin` | 13.10.0 | dependencies | Apache-2.0 |
| `firebase-functions` | 6.6.0 | dependencies | MIT |
| `firebase-tools` | 15.37.0 | devDependencies | MIT |
| `flatted` | ^3.3.3 | devDependencies | ISC |
| `fs-copy-file-sync` | ^1.1.1 | devDependencies | ? |
| `fs-teardown` | ^0.1.3 | devDependencies | ? |
| `get-port` | ^7.2.0 | devDependencies | ? |
| `glob` | ^10.0.0 | devDependencies | BlueOak-1.0.0, ISC |
| `glob-parent` | ^6.0.2 | dependencies | ISC |
| `globals` | ^16.2.0 | devDependencies | MIT |
| `got` | ^11.8.3 | devDependencies | ? |
| `gray-matter` | ^4.0.3 | devDependencies | ? |
| `happy-dom` | ^17.6.3 | devDependencies | ? |
| `hasown` | ^2.0.2 | dependencies | MIT |
| `hereby` | ^1.10.0 | devDependencies | ? |
| `ignore` | ^5.2.0 | dependencies | MIT |
| `imurmurhash` | ^0.1.4 | dependencies | MIT |
| `in-publish` | ^2.0.1 | devDependencies | ? |
| `is-core-module` | ^2.16.1 | dependencies | MIT |
| `is-glob` | ^4.0.0 | dependencies | MIT |
| `is-identifier` | ^1.1.0 | devDependencies | ? |
| `jackspeak` | =2.1.1 | devDependencies | BlueOak-1.0.0 |
| `jest` | ^29.0.1 | devDependencies | ? |
| `jest-resolve` | ^29.7.0 | devDependencies | ? |
| `jest-ts-webcompat-resolver` | ^1.0.0 | devDependencies | ? |
| `jiti` | ^2.6.1 | devDependencies | ? |
| `jiti-v2.0` | npm:jiti@2.0.x | devDependencies | ? |
| `jiti-v2.1` | npm:jiti@2.1.x | devDependencies | ? |
| `jsdom` | ^26.1.0 | devDependencies | ? |
| `json-diff` | ^0.7.3 | devDependencies | ? |
| `json-stable-stringify-without-jsonify` | ^1.0.1 | dependencies | MIT |
| `jsonc-parser` | =3.2.0 | devDependencies | ? |
| `knip` | ^5.60.2 | devDependencies | ? |
| `linklocal` | ^2.8.2 | devDependencies | ? |
| `lint-staged` | ^11.0.0 | devDependencies | ? |
| `local-pkg` | ^1.1.1 | devDependencies | ? |
| `lodash.isarray` | ^4.0.0 | devDependencies | ? |
| `lodash.merge` | ^4.6.2 | dependencies | MIT |
| `magic-string` | ^0.30.17 | dependencies | MIT |
| `markdown-it` | ^12.2.0 | devDependencies | ? |
| `markdown-it-container` | ^3.0.0 | devDependencies | ? |
| `markdownlint-cli` | ~0.35 | devDependencies | ? |
| `marked` | ^4.0.8 | devDependencies | MIT |
| `metascraper` | ^5.25.7 | devDependencies | ? |
| `metascraper-description` | ^5.25.7 | devDependencies | ? |
| `metascraper-image` | ^5.29.3 | devDependencies | ? |
| `metascraper-logo` | ^5.25.7 | devDependencies | ? |
| `metascraper-logo-favicon` | ^5.25.7 | devDependencies | ? |
| `metascraper-title` | ^5.25.7 | devDependencies | ? |
| `mime` | ^4.0.7 | devDependencies | MIT |
| `minimatch` | ^3.1.5 | dependencies | BlueOak-1.0.0, ISC |
| `minimist` | ^1.2.8 | devDependencies | MIT |
| `mocha` | ^11.7.1 | devDependencies | ? |
| `mocha-fivemat-progress-reporter` | ^0.1.0 | devDependencies | ? |
| `monocart-coverage-reports` | ^2.12.1 | devDependencies | ? |
| `ms` | ^2.1.3 | devDependencies | MIT |
| `nano-spawn` | ^2.1.0 | devDependencies | ? |
| `natural-compare` | ^1.4.0 | dependencies | MIT |
| `node-polyfill-webpack-plugin` | ^1.0.3 | devDependencies | ? |
| `npm-license` | ^0.3.3 | devDependencies | ? |
| `npm-run-all2` | ^9.0.3 | devDependencies | ? |
| `npm-which` | ^3.0.1 | devDependencies | ? |
| `nyc` | ^11.9.0 | devDependencies | ? |
| `object.fromentries` | ^2.0.8 | dependencies | MIT |
| `object.groupby` | ^1.0.3 | dependencies | MIT |
| `object.values` | ^1.2.1 | dependencies | MIT |
| `opener` | ^1.5.2 | devDependencies | ? |
| `optionator` | ^0.9.3 | dependencies | MIT |
| `outdent` | ^0.8.0 | devDependencies | ? |
| `pathe` | ^2.0.3 | dependencies | MIT |
| `picocolors` | ^1.1.1 | devDependencies | ISC |
| `picomatch` | ^4.0.2 | dependencies | MIT |
| `pirates` | ^4.0.5 | devDependencies | ? |
| `playwright` | ^1.50.1 | devDependencies | Apache-2.0 |
| `prettier` | ^3.0.2 | devDependencies | MIT |
| `pretty-format` | ^29.7.0 | devDependencies | ? |
| `progress` | ^2.0.3 | devDependencies | MIT |
| `prompts` | ^2.4.2 | devDependencies | ? |
| `proxyquire` | ^2.0.1 | devDependencies | ? |
| `puppeteer` | ^25.16.0 | devDependencies | ? |
| `react` | 18.3.1 | dependencies | MIT |
| `react-dom` | 18.3.1 | dependencies | MIT |
| `recast` | ^0.23.0 | devDependencies | ? |
| `redux` | ^3.7.2 | devDependencies | ? |
| `regenerator-runtime` | ^0.14.0 | devDependencies | ? |
| `resolve` | ^2.0.0-next.6 | dependencies | MIT |
| `rimraf` | ^2.7.1 | devDependencies | ISC |
| `rollup` | ^2.52.7 | devDependencies | MIT |
| `rollup-plugin-dts` | ^6.1.1 | devDependencies | ? |
| `safe-publish-latest` | ^2.0.0 | devDependencies | ? |
| `semver` | ^7.5.3 | devDependencies | ISC |
| `shelljs` | ^0.10.0 | devDependencies | ? |
| `sinon` | ^11.0.0 | devDependencies | ? |
| `source-map-support` | ^0.5.21 | devDependencies | MIT |
| `std-env` | ^3.9.0 | dependencies | MIT |
| `string.prototype.trimend` | ^1.0.9 | dependencies | MIT |
| `strip-literal` | ^3.0.0 | devDependencies | MIT |
| `tinybench` | ^2.9.0 | dependencies | MIT |
| `tinyexec` | ^0.3.2 | dependencies | MIT |
| `tinyglobby` | ^0.2.14 | dependencies | MIT |
| `tinypool` | ^1.1.1 | dependencies | MIT |
| `tinyrainbow` | ^2.0.0 | dependencies | MIT |
| `tmp` | ^0.2.1 | devDependencies | MIT |
| `tsconfig-paths` | ^3.15.0 | dependencies | MIT |
| `tsd` | ^0.31.2 | devDependencies | ? |
| `tslib` | ^2.8.1 | devDependencies | 0BSD |
| `tsx` | 4.23.15 | devDependencies | MIT |
| `type-fest` | ^5.10.0 | devDependencies | (MIT OR CC0-1.0) |
| `typescript` | ^5.3.3 | devDependencies | Apache-2.0 |
| `typescript-eslint` | ^8.24.1 | devDependencies | MIT |
| `typescript-eslint-parser` | ^15 || ^20 || ^22 | devDependencies | ? |
| `vite` | 7.3.8 | devDependencies | MIT |
| `vite-node` | 3.2.4 | dependencies | MIT |
| `vite-plugin-pwa` | 2.0.0 | devDependencies | MIT |
| `vitest` | ^5.0.3 | devDependencies | MIT |
| `webpack` | ^5.23.0 | devDependencies | ? |
| `webpack-cli` | ^4.5.0 | devDependencies | ? |
| `which` | ^3.0.1 | devDependencies | ISC |
| `why-is-node-running` | ^2.3.0 | dependencies | MIT |
| `workbox-build` | 7.4.1 | devDependencies | MIT |
| `workbox-core` | 7.4.1 | devDependencies | MIT |
| `workbox-precaching` | 7.4.1 | devDependencies | MIT |
| `workbox-routing` | 7.4.1 | devDependencies | MIT |
| `workbox-strategies` | 7.4.1 | devDependencies | MIT |
| `workbox-window` | 7.4.1 | devDependencies | MIT |
| `ws` | ^8.18.2 | devDependencies | MIT |
| `xo` | ^5.0.1 | devDependencies | ? |
| `yaml` | 2.9.1 | devDependencies | ISC |
| `yorkie` | ^2.0.0 | devDependencies | ? |

## Every package in the lockfile, by licence

### MIT (852)

@apideck/better-ajv-errors@0.3.7, @apidevtools/json-schema-ref-parser@9.1.2, @babel/code-frame@7.29.20, @babel/compat-data@7.29.17, @babel/core@7.29.20, @babel/generator@7.29.20, @babel/helper-annotate-as-pure@7.29.17, @babel/helper-compilation-targets@7.29.17, @babel/helper-create-class-features-plugin@7.29.20, @babel/helper-create-regexp-features-plugin@7.29.20, @babel/helper-define-polyfill-provider@0.6.8, @babel/helper-globals@7.29.17, @babel/helper-member-expression-to-functions@7.29.18, @babel/helper-module-imports@7.29.17, @babel/helper-module-transforms@7.29.20, @babel/helper-optimise-call-expression@7.29.17, @babel/helper-plugin-utils@7.29.17, @babel/helper-remap-async-to-generator@7.29.17, @babel/helper-replace-supers@7.29.17, @babel/helper-skip-transparent-expression-wrappers@7.29.17, @babel/helper-string-parser@7.29.20, @babel/helper-validator-identifier@7.29.20, @babel/helper-validator-option@7.29.17, @babel/helper-wrap-function@7.29.18, @babel/helpers@7.29.20, @babel/parser@7.29.20, @babel/plugin-bugfix-firefox-class-in-computed-class-key@7.29.17, @babel/plugin-bugfix-safari-class-field-initializer-scope@7.29.17, @babel/plugin-bugfix-safari-id-destructuring-collision-in-function-expression@7.29.17, @babel/plugin-bugfix-safari-rest-destructuring-rhs-array@7.29.17, @babel/plugin-bugfix-v8-spread-parameters-in-optional-chaining@7.29.17, @babel/plugin-bugfix-v8-static-class-fields-redefine-readonly@7.29.17, @babel/plugin-proposal-private-property-in-object@7.21.0-placeholder-for-preset-env.2, @babel/plugin-syntax-import-assertions@7.29.17, @babel/plugin-syntax-import-attributes@7.29.17, @babel/plugin-syntax-unicode-sets-regex@7.18.6, @babel/plugin-transform-arrow-functions@7.29.17, @babel/plugin-transform-async-generator-functions@7.29.18, @babel/plugin-transform-async-to-generator@7.29.17, @babel/plugin-transform-block-scoped-functions@7.29.17, @babel/plugin-transform-block-scoping@7.29.20, @babel/plugin-transform-class-properties@7.29.17, @babel/plugin-transform-class-static-block@7.29.17, @babel/plugin-transform-classes@7.29.20, @babel/plugin-transform-computed-properties@7.29.17, @babel/plugin-transform-destructuring@7.29.17, @babel/plugin-transform-dotall-regex@7.29.17, @babel/plugin-transform-duplicate-keys@7.29.17, @babel/plugin-transform-duplicate-named-capturing-groups-regex@7.29.17, @babel/plugin-transform-dynamic-import@7.29.17, @babel/plugin-transform-explicit-resource-management@7.29.17, @babel/plugin-transform-exponentiation-operator@7.29.17, @babel/plugin-transform-export-namespace-from@7.29.17, @babel/plugin-transform-for-of@7.29.17, @babel/plugin-transform-function-name@7.29.17, @babel/plugin-transform-json-strings@7.29.17, @babel/plugin-transform-literals@7.29.17, @babel/plugin-transform-logical-assignment-operators@7.29.17, @babel/plugin-transform-member-expression-literals@7.29.17, @babel/plugin-transform-modules-amd@7.29.17, @babel/plugin-transform-modules-commonjs@7.29.17, @babel/plugin-transform-modules-systemjs@7.29.18, @babel/plugin-transform-modules-umd@7.29.17, @babel/plugin-transform-named-capturing-groups-regex@7.29.17, @babel/plugin-transform-new-target@7.29.17, @babel/plugin-transform-nullish-coalescing-operator@7.29.17, @babel/plugin-transform-numeric-separator@7.29.17, @babel/plugin-transform-object-rest-spread@7.29.17, @babel/plugin-transform-object-super@7.29.17, @babel/plugin-transform-optional-catch-binding@7.29.17, @babel/plugin-transform-optional-chaining@7.29.17, @babel/plugin-transform-parameters@7.29.20, @babel/plugin-transform-private-methods@7.29.17, @babel/plugin-transform-private-property-in-object@7.29.17, @babel/plugin-transform-property-literals@7.29.17, @babel/plugin-transform-react-jsx-self@7.29.7, @babel/plugin-transform-react-jsx-source@7.29.7, @babel/plugin-transform-regenerator@7.29.20, @babel/plugin-transform-regexp-modifiers@7.29.20, @babel/plugin-transform-reserved-words@7.29.17, @babel/plugin-transform-shorthand-properties@7.29.17, @babel/plugin-transform-spread@7.29.18, @babel/plugin-transform-sticky-regex@7.29.17, @babel/plugin-transform-template-literals@7.29.17, @babel/plugin-transform-typeof-symbol@7.29.17, @babel/plugin-transform-unicode-escapes@7.29.20, @babel/plugin-transform-unicode-property-regex@7.29.17, @babel/plugin-transform-unicode-regex@7.29.17, @babel/plugin-transform-unicode-sets-regex@7.29.17, @babel/preset-env@7.29.20, @babel/preset-modules@0.1.6-no-external-plugins, @babel/runtime@7.29.20, @babel/template@7.29.17, @babel/traverse@7.29.20, @babel/types@7.29.20, @bcoe/v8-coverage@1.0.2, @colors/colors@1.5.0, @colors/colors@1.6.0, @colors/colors@1.6.1, @dabh/diagnostics@2.0.9, @esbuild/linux-x64@0.28.2, @eslint-community/eslint-utils@4.10.1, @eslint-community/regexpp@4.12.4, @eslint/eslintrc@3.3.7, @eslint/js@9.39.5, @fastify/busboy@3.2.7, @hono/node-server@2.1.13, @inquirer/ansi@1.0.2, @inquirer/checkbox@4.3.2, @inquirer/confirm@5.1.21, @inquirer/core@10.3.2, @inquirer/editor@4.2.23, @inquirer/expand@4.0.23, @inquirer/external-editor@1.0.3, @inquirer/figures@1.0.15, @inquirer/input@4.3.1, @inquirer/number@3.0.23, @inquirer/password@4.0.23, @inquirer/prompts@7.10.1, @inquirer/rawlist@4.1.11, @inquirer/search@3.2.2, @inquirer/select@4.4.2, @inquirer/type@3.0.10, @istanbuljs/schema@0.1.6, @jridgewell/gen-mapping@0.3.13, @jridgewell/remapping@2.3.5, @jridgewell/resolve-uri@3.1.3, @jridgewell/source-map@0.3.11, @jridgewell/sourcemap-codec@1.6.0, @jridgewell/trace-mapping@0.3.31, @js-sdsl/ordered-map@4.4.2, @jsdevtools/ono@7.1.3, @modelcontextprotocol/sdk@1.32.2, @nodable/entities@3.1.0, @pkgjs/parseargs@0.11.0, @pnpm/config.env-replace@1.1.0, @pnpm/network.ca-file@1.0.2, @pnpm/npm-conf@3.0.3, @rolldown/pluginutils@1.0.0-rc.3, @rollup/plugin-babel@6.1.0, @rollup/plugin-node-resolve@16.1.0, @rollup/plugin-replace@6.1.0, @rollup/plugin-terser@1.1.0, @rollup/pluginutils@5.6.1, @rollup/rollup-linux-x64-gnu@4.71.1, @rollup/rollup-linux-x64-musl@4.71.1, @rtsao/scc@1.1.0, @sindresorhus/is@4.6.0, @so-ric/colorspace@1.1.6, @tootallnate/once@2.0.1, @types/babel__core@7.20.5, @types/babel__generator@7.27.1, @types/babel__template@7.4.4, @types/babel__traverse@7.28.0, @types/body-parser@2.2.0, @types/caseless@0.12.5, @types/chai@5.2.3, @types/connect@3.4.38, @types/cors@2.8.19, @types/deep-eql@4.0.2, @types/estree@1.0.11, @types/express-serve-static-core@4.19.9, @types/express@4.17.25, @types/http-errors@2.0.5, @types/json-schema@7.0.15, @types/json5@0.0.29, @types/jsonwebtoken@9.0.10, @types/long@4.0.2, @types/mime@1.3.5, @types/ms@2.1.0, @types/node@20.19.43, @types/prop-types@15.7.15, @types/qs@6.15.1, @types/range-parser@1.2.7, @types/react-dom@18.3.7, @types/react@18.3.32, @types/request@2.48.13, @types/resolve@1.20.2, @types/send@0.17.6, @types/send@1.2.1, @types/serve-static@1.15.10, @types/tough-cookie@4.0.5, @types/triple-beam@1.3.5, @types/trusted-types@2.0.7, @typescript-eslint/eslint-plugin@8.74.0, @typescript-eslint/parser@8.74.0, @typescript-eslint/project-service@8.74.0, @typescript-eslint/scope-manager@8.74.0, @typescript-eslint/tsconfig-utils@8.74.0, @typescript-eslint/type-utils@8.74.0, @typescript-eslint/types@8.74.0, @typescript-eslint/typescript-estree@8.74.0, @typescript-eslint/utils@8.74.0, @typescript-eslint/visitor-keys@8.74.0, @vitejs/plugin-react@5.2.0, @vitest/coverage-v8@3.2.7, @vitest/expect@3.2.7, @vitest/mocker@3.2.7, @vitest/pretty-format@3.2.7, @vitest/runner@3.2.7, @vitest/snapshot@3.2.7, @vitest/spy@3.2.7, @vitest/utils@3.2.7, abort-controller@3.0.0, accepts@1.3.9, accepts@2.0.0, acorn-jsx@5.3.2, acorn@8.19.2, agent-base@6.0.2, agent-base@7.1.4, ajv-formats@2.1.1, ajv-formats@3.0.1, ajv@6.15.0, ajv@8.20.0, ansi-escapes@7.3.0, ansi-regex@5.0.1, ansi-regex@6.6.0, ansi-styles@4.3.0, ansi-styles@6.2.3, any-promise@1.3.0, anynum@1.0.1, archiver-utils@5.0.2, archiver@7.0.1, array-buffer-byte-length@1.0.2, array-flatten@1.1.1, array-includes@3.2.1, array.prototype.findlastindex@1.2.6, array.prototype.flat@1.3.3, array.prototype.flatmap@1.3.3, arraybuffer.prototype.slice@1.0.4, arrify@2.0.1, as-array@2.0.0, assertion-error@2.0.1, ast-v8-to-istanbul@0.3.12, async-function@1.0.0, async-lock@1.4.1, async-retry@1.3.3, async@3.2.6, asynckit@0.4.0, available-typed-arrays@1.0.7, babel-plugin-polyfill-corejs2@0.4.17, babel-plugin-polyfill-corejs3@0.14.2, babel-plugin-polyfill-regenerator@0.6.8, balanced-match@1.0.2, balanced-match@4.0.4, base64-js@1.5.1, basic-auth-connect@1.1.0, basic-auth@2.0.1, bignumber.js@9.3.1, bl@4.1.0, body-parser@1.20.9, body-parser@2.4.0, boxen@5.1.2, brace-expansion@1.1.22, brace-expansion@2.1.8, brace-expansion@5.1.4, browserslist@4.29.6, buffer-crc32@1.0.0, buffer-from@1.1.2, buffer@5.7.1, buffer@6.0.3, bytes@3.1.2, cac@6.7.14, call-bind-apply-helpers@1.0.2, call-bind@1.0.9, call-bound@1.0.4, call-me-maybe@1.0.2, callsites@3.1.0, camelcase@6.3.0, chai@5.3.3, chalk@4.1.2, chalk@5.6.2, char-regex@1.0.2, chardet@2.2.0, check-error@2.1.3, chokidar@4.0.3, ci-info@2.0.0, cjson@0.3.3, cli-boxes@2.2.1, cli-cursor@3.1.0, cli-spinners@2.9.2, cli-table3@0.6.5, clone@1.0.4, color-convert@2.0.1, color-convert@3.1.3, color-name@1.1.4, color-name@2.1.1, color-string@2.1.4, color@5.0.3, colorette@2.0.20, combined-stream@1.0.8, commander@10.0.1, commander@2.20.3, commander@5.1.0, common-tags@1.8.2, compress-commons@6.0.2, compressible@2.0.18, compression@1.8.2, concat-map@0.0.1, config-chain@1.1.13, connect@3.7.0, content-disposition@0.5.4, content-disposition@2.0.1, content-type@1.0.5, content-type@2.1.0, convert-source-map@2.0.0, cookie-signature@1.0.7, cookie-signature@1.2.2, cookie@0.7.2, core-js-compat@3.51.0, core-util-is@1.0.3, cors@2.8.6, crc32-stream@6.0.0, cross-env@7.0.3, cross-spawn@7.1.2, crypto-random-string@2.0.0, csstype@3.2.4, csv-parse@7.0.3, data-uri-to-buffer@4.0.1, data-view-buffer@1.0.2, data-view-byte-length@1.0.2, data-view-byte-offset@1.0.1, debug@2.6.9, debug@3.2.7, debug@4.3.1, debug@4.4.3, deep-eql@5.0.2, deep-extend@0.6.0, deep-is@0.1.4, deepmerge@4.3.1, defaults@1.0.4, define-data-property@1.1.4, define-properties@1.2.1, delayed-stream@1.0.0, depd@2.0.0, destroy@1.2.0, discontinuous-range@1.0.0, dot-prop@5.3.0, dunder-proto@1.0.1, duplexify@4.1.3, eastasianwidth@0.2.0, ee-first@1.1.1, emoji-regex@8.0.0, emoji-regex@9.2.2, emojilib@2.4.0, enabled@2.0.0, encodeurl@1.0.4, encodeurl@2.0.3, end-of-stream@1.4.5, env-paths@2.2.1, environment@1.1.0, es-abstract-get@1.0.0, es-abstract@1.24.2, es-define-property@1.0.1, es-errors@1.3.0, es-module-lexer@1.7.0, es-object-atoms@1.1.2, es-set-tostringtag@2.1.0, es-shim-unscopables@1.1.0, es-to-primitive@1.3.4, esbuild@0.28.2, escalade@3.2.0, escape-goat@2.1.1, escape-html@1.0.3, escape-string-regexp@4.0.0, eslint-config-prettier@10.1.9, eslint-import-resolver-node@0.3.10, eslint-module-utils@2.14.0, eslint-plugin-import@2.32.0, eslint@9.39.5, estree-walker@2.0.2, estree-walker@3.0.3, eta@4.6.1, etag@1.8.1, event-target-shim@5.0.1, events-listener@1.1.0, events@3.3.0, eventsource-parser@3.1.1, eventsource@3.0.7, exegesis-express@4.0.0, exegesis@4.3.0, express-rate-limit@8.7.6, express@4.22.3, express@5.3.0, extend@3.0.2, farmhash-modern@1.1.0, fast-deep-equal@3.1.3, fast-fifo@1.3.2, fast-json-stable-stringify@2.1.0, fast-levenshtein@2.0.6, fast-xml-builder@1.3.2, fast-xml-parser@5.12.1, fdir@6.5.0, fecha@4.2.3, fetch-blob@3.2.0, file-entry-cache@8.0.0, finalhandler@1.1.2, finalhandler@1.3.2, finalhandler@2.1.1, find-up@5.0.0, firebase-functions@6.6.0, firebase-tools@15.37.0, flat-cache@4.0.1, fn.name@1.1.0, for-each@0.3.5, form-data@2.5.7, form-data@4.0.7, formdata-polyfill@4.0.10, forwarded@0.2.0, fresh@0.5.2, fresh@2.0.0, fs-extra@10.1.0, fs-extra@9.1.0, function-bind@1.1.2, function.prototype.name@1.2.0, functional-red-black-tree@1.0.1, functions-have-names@1.2.3, fuzzy@0.1.3, generator-function@2.0.1, gensync@1.0.0-beta.2, get-intrinsic@1.3.0, get-proto@1.0.1, get-symbol-description@1.1.0, glob-slash@1.0.0, glob-slasher@1.0.1, global-dirs@3.0.1, globals@14.0.0, globals@17.14.0, globalthis@1.0.4, gopd@1.2.0, gtoken@7.1.0, gtoken@8.0.0, has-bigints@1.1.0, has-flag@4.0.0, has-property-descriptors@1.0.2, has-proto@1.2.0, has-symbols@1.1.0, has-tostringtag@1.0.2, has-yarn@2.1.0, hasown@2.0.4, hono@4.13.27, html-entities@2.6.0, html-escaper@2.0.2, http-errors@2.0.1, http-parser-js@0.5.10, http-proxy-agent@5.0.0, http-proxy-agent@7.0.2, https-proxy-agent@5.0.1, https-proxy-agent@7.0.6, iconv-lite@0.4.24, iconv-lite@0.7.3, ignore@5.3.2, ignore@7.0.18, import-fresh@3.3.1, import-lazy@2.1.0, imurmurhash@0.1.4, internal-slot@1.1.0, ip-address@10.7.7, ip-regex@2.1.0, ipaddr.js@1.9.1, is-array-buffer@3.0.5, is-async-function@2.1.1, is-bigint@1.1.0, is-boolean-object@1.2.2, is-callable@1.2.7, is-ci@2.0.0, is-core-module@2.18.0, is-data-view@1.0.3, is-date-object@1.1.0, is-document.all@1.0.0, is-extglob@2.1.1, is-finalizationregistry@1.1.1, is-fullwidth-code-point@3.0.0, is-generator-function@1.1.2, is-glob@4.0.3, is-installed-globally@0.4.0, is-interactive@1.0.0, is-map@2.0.3, is-module@1.0.0, is-negative-zero@2.0.3, is-npm@5.0.0, is-number-object@1.1.1, is-obj@1.0.1, is-obj@2.0.0, is-path-inside@3.0.3, is-promise@4.0.0, is-regex@1.2.1, is-regexp@1.0.0, is-set@2.0.3, is-shared-array-buffer@1.0.4, is-stream-ended@0.1.4, is-stream@2.0.1, is-string@1.1.1, is-symbol@1.1.1, is-typed-array@1.1.15, is-typedarray@1.0.0, is-unicode-supported@0.1.0, is-unsafe@2.0.3, is-url@1.2.4, is-weakmap@2.0.2, is-weakref@1.1.1, is-weakset@2.0.4, is-wsl@1.1.0, is-yarn-global@0.3.0, is2@2.0.1, isarray@0.0.1, isarray@1.0.0, isarray@2.0.5, isomorphic-fetch@3.0.0, jju@1.4.0, join-path@1.1.1, jose@4.15.9, jose@6.3.1, js-tokens@10.0.3, js-tokens@4.0.0, js-tokens@9.0.1, js-yaml@4.3.3, jsesc@3.1.0, json-bigint@1.0.0, json-buffer@3.0.1, json-parse-helpfulerror@1.0.3, json-ptr@3.1.1, json-schema-traverse@0.4.1, json-schema-traverse@1.0.0, json-stable-stringify-without-jsonify@1.0.1, json5@1.0.2, json5@2.2.3, jsonfile@6.2.1, jsonpointer@5.0.1, jsonwebtoken@9.0.3, jwa@2.0.1, jwks-rsa@3.2.2, jws@4.0.1, keyv@4.5.4, kuler@2.0.0, lazystream@1.0.1, leven@3.1.0, levn@0.4.1, limiter@1.1.5, locate-path@6.0.0, lodash._objecttypes@2.4.1, lodash.camelcase@4.3.0, lodash.clonedeep@4.5.0, lodash.debounce@4.0.8, lodash.includes@4.3.0, lodash.isboolean@3.0.3, lodash.isinteger@4.0.4, lodash.isnumber@3.0.3, lodash.isobject@2.4.1, lodash.isplainobject@4.0.6, lodash.isstring@4.0.1, lodash.merge@4.6.2, lodash.once@4.1.1, lodash.snakecase@4.1.1, lodash@4.18.1, log-symbols@4.1.0, logform@2.7.0, loose-envify@1.4.0, loupe@3.2.1, lru-memoizer@2.3.0, lsofi@2.0.0, magic-string@0.30.21, magicast@0.3.5, make-dir@3.1.0, make-dir@4.0.0, marked-terminal@7.3.1, marked@13.0.3, math-intrinsics@1.1.0, media-typer@0.3.0, media-typer@1.1.1, merge-descriptors@1.0.3, merge-descriptors@2.0.0, methods@1.1.2, mime-db@1.52.0, mime-db@1.54.0, mime-types@2.1.35, mime-types@3.0.2, mime@1.6.0, mime@3.0.0, mimic-fn@2.1.0, minimist@1.2.8, morgan@1.12.1, ms@2.0.0, ms@2.1.2, ms@2.1.3, mz@2.7.0, nan@2.30.0, nanoid@3.3.20, natural-compare@1.4.0, nearley@2.20.1, negotiator@0.6.5, negotiator@1.1.0, node-domexception@1.0.0, node-emoji@2.2.0, node-exports-info@1.6.2, node-fetch@2.7.0, node-fetch@3.3.2, node-gyp@13.2.0, node-releases@2.0.69, normalize-path@3.0.0, object-assign@4.1.1, object-hash@3.0.0, object-inspect@1.14.0, object-keys@1.1.1, object.assign@4.1.7, object.entries@1.1.9, object.fromentries@2.0.8, object.groupby@1.0.3, object.values@1.2.1, on-finished@2.3.0, on-finished@2.4.2, on-headers@1.1.0, one-time@1.0.0, onetime@5.1.2, open@6.4.0, openapi3-ts@3.2.0, optionator@0.9.4, ora@5.4.1, own-keys@1.0.2, p-defer@3.0.0, p-limit@3.1.0, p-locate@5.0.0, p-throttle@8.1.1, parent-module@1.0.1, parse5-htmlparser2-tree-adapter@6.0.1, parse5@5.1.1, parse5@6.0.1, parseurl@1.3.3, path-exists@4.0.0, path-expression-matcher@1.6.2, path-key@3.1.1, path-parse@1.0.7, path-to-regexp@0.1.13, path-to-regexp@1.9.0, path-to-regexp@8.4.2, pathe@2.0.3, pathval@2.0.1, pg-cloudflare@1.4.1, pg-connection-string@2.14.1, pg-gateway@0.3.0-beta.4, pg-pool@3.14.0, pg-protocol@1.16.1, pg-types@2.2.0, pg@8.23.1, pgpass@1.0.5, picomatch@4.0.7, pkce-challenge@5.0.2, portfinder@1.0.38, possible-typed-array-names@1.1.0, postcss@8.5.35, postgres-array@2.0.0, postgres-bytea@1.0.1, postgres-date@1.0.7, postgres-interval@1.2.0, prelude-ls@1.2.1, prettier@3.10.1, pretty-bytes@5.6.0, pretty-bytes@6.1.1, process-nextick-args@2.0.1, process@0.11.10, progress@2.0.3, promise-breaker@6.0.0, proxy-addr@2.0.8, punycode@2.3.1, pupa@2.1.1, randexp@0.4.6, range-parser@1.2.1, range-parser@1.3.0, raw-body@2.5.3, raw-body@3.0.2, re2js@2.11.0, react-dom@18.3.1, react-refresh@0.18.0, react@18.3.1, readable-stream@2.3.8, readable-stream@3.6.2, readable-stream@4.8.0, readdirp@4.1.2, reflect.getprototypeof@1.0.10, regenerate-unicode-properties@10.3.0, regenerate@1.5.0, regexp.prototype.flags@1.5.4, regexpu-core@6.6.0, registry-auth-token@5.1.1, registry-url@5.1.0, regjsgen@0.9.0, require-directory@2.1.1, require-from-string@2.0.2, resolve-from@4.0.0, resolve@1.22.14, resolve@2.0.0-next.7, restore-cursor@3.1.0, ret@0.1.15, retry-request@7.0.2, retry-request@8.0.4, retry-request@9.2.0, retry@0.13.1, rollup@4.71.1, router@2.3.0, safe-array-concat@1.1.4, safe-buffer@5.1.2, safe-buffer@5.2.1, safe-push-apply@1.0.0, safe-regex-test@1.1.0, safe-stable-stringify@2.5.0, safer-buffer@2.1.2, scheduler@0.23.2, semver-diff@3.1.1, send@0.19.2, send@1.2.1, serve-static@1.16.3, serve-static@2.2.1, set-function-length@1.2.2, set-function-name@2.0.2, set-proto@1.0.0, shebang-command@2.0.0, shebang-regex@3.0.0, side-channel-list@1.0.1, side-channel-map@1.0.1, side-channel-weakmap@1.0.2, side-channel@1.1.1, skin-tone@2.0.0, smob@1.6.2, source-map-support@0.5.21, sql-formatter@15.10.1, stack-trace@0.0.10, stackback@0.0.2, statuses@1.5.0, statuses@2.0.2, std-env@3.10.0, stop-iteration-iterator@1.1.0, stream-events@1.0.5, stream-shift@1.0.3, streamx@2.28.1, string-width@4.2.3, string-width@5.1.2, string.prototype.matchall@4.1.0, string.prototype.trim@1.2.11, string.prototype.trimend@1.0.10, string.prototype.trimstart@1.0.8, string_decoder@1.1.1, string_decoder@1.4.0, strip-ansi@6.0.1, strip-ansi@7.2.0, strip-bom@3.0.0, strip-comments@2.0.1, strip-json-comments@2.0.1, strip-json-comments@3.1.1, strip-literal@3.1.0, strnum@2.5.1, stubs@3.0.0, superstatic@10.0.0, supports-color@7.2.0, supports-hyperlinks@3.2.0, supports-preserve-symlinks-flag@1.0.0, tar-stream@3.3.0, tcp-port-used@1.0.3, teex@1.0.1, temp-dir@2.0.0, tempy@0.6.0, text-hex@1.0.0, thenify-all@1.6.0, thenify@3.3.1, tinybench@2.9.0, tinyexec@0.3.2, tinyglobby@0.2.17, tinypool@2.2.0, tinyrainbow@2.0.0, tinyspy@4.0.6, tmp@0.2.7, toidentifier@1.0.1, toxic@1.0.1, tr46@0.0.3, triple-beam@1.4.1, ts-api-utils@2.5.0, tsconfig-paths@3.15.0, tsscmp@1.0.6, tsx@4.23.15, type-check@0.4.0, type-is@1.6.18, type-is@2.1.0, typed-array-buffer@1.0.3, typed-array-byte-length@1.0.3, typed-array-byte-offset@1.0.5, typed-array-length@1.0.8, typedarray-to-buffer@3.1.5, typescript-eslint@8.74.0, unbox-primitive@1.1.0, undici-types@6.21.0, undici@6.29.2, undici@8.14.1, unicode-canonical-property-names-ecmascript@2.0.1, unicode-emoji-modifier-base@1.0.0, unicode-match-property-ecmascript@2.0.0, unicode-match-property-value-ecmascript@2.2.1, unicode-property-aliases-ecmascript@2.2.0, unique-string@2.0.0, universalify@2.0.1, unpipe@1.0.0, upath@1.2.0, update-browserslist-db@1.4.0, url-join@0.0.1, util-deprecate@1.0.2, utils-merge@1.0.1, uuid@9.0.1, vary@1.1.2, vite-node@3.2.4, vite-plugin-pwa@2.0.0, vite@7.3.8, vitest@3.2.7, wcwidth@1.0.1, web-streams-polyfill@3.3.3, whatwg-fetch@3.6.20, whatwg-url@5.0.0, which-boxed-primitive@1.1.1, which-builtin-type@1.2.1, which-collection@1.0.2, which-typed-array@1.1.24, why-is-node-running@2.3.0, widest-line@3.1.0, winston-transport@4.9.0, winston@3.19.0, word-wrap@1.2.5, workbox-background-sync@7.4.1, workbox-broadcast-update@7.4.1, workbox-build@7.4.1, workbox-cacheable-response@7.4.1, workbox-core@7.4.1, workbox-expiration@7.4.1, workbox-google-analytics@7.4.1, workbox-navigation-preload@7.4.1, workbox-precaching@7.4.1, workbox-range-requests@7.4.1, workbox-recipes@7.4.1, workbox-routing@7.4.1, workbox-strategies@7.4.1, workbox-streams@7.4.1, workbox-sw@7.4.1, workbox-window@7.4.1, wrap-ansi@6.2.0, wrap-ansi@7.0.0, wrap-ansi@8.1.0, ws@8.23.2, xdg-basedir@4.0.0, xml-naming@0.3.1, xtend@4.0.2, yargs@16.2.2, yargs@17.7.3, yocto-queue@0.1.0, yoctocolors-cjs@2.1.3, zip-stream@6.0.1, zod@4.6.7

### Apache-2.0 (144)

@ampproject/remapping@2.3.0, @electric-sql/pglite-tools@0.2.21, @electric-sql/pglite@0.2.17, @eslint/config-array@0.21.2, @eslint/config-helpers@0.4.2, @eslint/core@0.17.0, @eslint/object-schema@2.1.7, @eslint/plugin-kit@0.4.1, @firebase/ai@2.16.0, @firebase/analytics-compat@0.2.31, @firebase/analytics-types@0.8.5, @firebase/analytics@0.10.25, @firebase/app-check-compat@0.4.7, @firebase/app-check-interop-types@0.3.5, @firebase/app-check-interop-types@0.3.6, @firebase/app-check-types@0.5.5, @firebase/app-check@0.13.1, @firebase/app-compat@0.5.18, @firebase/app-types@0.9.6, @firebase/app@0.16.2, @firebase/auth-compat@0.6.11, @firebase/auth-interop-types@0.2.6, @firebase/auth-types@0.13.2, @firebase/auth@1.13.6, @firebase/component@0.7.5, @firebase/component@0.7.6, @firebase/data-connect@0.7.4, @firebase/database-compat@2.1.10, @firebase/database-compat@2.1.7, @firebase/database-types@1.0.22, @firebase/database-types@1.0.23, @firebase/database@1.1.5, @firebase/database@1.1.8, @firebase/firestore-compat@0.4.14, @firebase/firestore-types@3.0.5, @firebase/firestore@4.17.2, @firebase/functions-compat@0.5.0, @firebase/functions-types@0.6.5, @firebase/functions@0.14.0, @firebase/installations-compat@0.2.24, @firebase/installations-types@0.5.5, @firebase/installations@0.6.24, @firebase/logger@0.5.2, @firebase/messaging-compat@0.2.30, @firebase/messaging-interop-types@0.2.6, @firebase/messaging@0.13.3, @firebase/performance-compat@0.2.27, @firebase/performance-types@0.2.5, @firebase/performance@0.7.14, @firebase/remote-config-compat@0.2.29, @firebase/remote-config-types@0.5.2, @firebase/remote-config@0.9.2, @firebase/rules-unit-testing@5.0.2, @firebase/storage-compat@0.4.5, @firebase/storage-types@0.8.5, @firebase/storage@0.14.5, @firebase/util@1.15.3, @firebase/util@1.15.4, @firebase/webchannel-wrapper@1.0.7, @google-cloud/cloud-sql-connector@1.13.2, @google-cloud/firestore@7.11.6, @google-cloud/paginator@5.0.2, @google-cloud/paginator@6.1.0, @google-cloud/precise-date@5.2.0, @google-cloud/projectify@4.0.0, @google-cloud/projectify@5.2.0, @google-cloud/promisify@4.0.0, @google-cloud/promisify@5.1.0, @google-cloud/pubsub@5.3.1, @google-cloud/sql@0.35.0, @google-cloud/storage@7.22.0, @googleapis/sqladmin@43.0.0, @grpc/grpc-js@1.14.7, @grpc/proto-loader@0.7.15, @grpc/proto-loader@0.8.1, @humanfs/core@0.19.2, @humanfs/node@0.16.8, @humanfs/types@0.15.0, @humanwhocodes/module-importer@1.0.1, @humanwhocodes/retry@0.4.3, @opentelemetry/api@1.10.0, @opentelemetry/api@1.9.1, @opentelemetry/core@1.30.1, @opentelemetry/semantic-conventions@1.28.0, @opentelemetry/semantic-conventions@1.39.0, @playwright/test@1.65.1, @trickfilm400/rollup-plugin-off-main-thread@3.0.0-pre1, b4a@1.9.1, bare-buffer@3.7.4, bare-events@2.10.3, bare-fs@4.10.0, bare-path@3.1.3, bare-stream@2.13.4, bare-url@2.7.0, baseline-browser-mapping@2.11.44, crc-32@1.2.2, doctrine@2.1.0, ecdsa-sig-formatter@1.0.11, ejs@3.1.10, eslint-visitor-keys@3.4.3, eslint-visitor-keys@4.2.1, eslint-visitor-keys@5.0.1, events-universal@1.0.1, expect-type@1.4.0, exponential-backoff@3.1.3, faye-websocket@0.11.4, filelist@1.0.6, firebase-admin@13.10.0, firebase@12.19.0, gaxios@6.7.1, gaxios@7.1.3, gaxios@7.3.1, gaxios@8.4.0, gcp-metadata@6.1.1, gcp-metadata@8.1.2, gcp-metadata@8.1.4, gcp-metadata@9.3.0, google-auth-library@10.5.0, google-auth-library@10.9.1, google-auth-library@11.4.1, google-auth-library@9.15.1, google-gax@4.6.1, google-gax@5.0.8, google-gax@6.18.1, google-logging-utils@0.0.2, google-logging-utils@1.1.3, google-logging-utils@1.2.0, google-logging-utils@2.4.0, googleapis-common@9.4.1, jake@10.9.4, long@5.3.2, playwright-core@1.65.1, playwright@1.65.1, proto3-json-serializer@2.0.2, proto3-json-serializer@3.0.4, proto3-json-serializer@4.2.0, readdir-glob@1.1.3, teeny-request@10.1.4, teeny-request@9.0.0, text-decoder@1.2.7, typescript@5.9.3, web-vitals@4.2.4, websocket-driver@0.8.3, websocket-extensions@0.3.0

### ISC (57)

@isaacs/cliui@8.0.2, abbrev@5.0.0, ansi-align@3.0.1, at-least-node@1.0.0, cli-highlight@2.1.11, cli-width@4.1.0, cliui@7.0.4, cliui@8.0.1, electron-to-chromium@1.5.507, flatted@3.6.1, foreground-child@3.3.1, get-caller-file@2.0.5, get-own-enumerable-property-symbols@3.0.2, glob-parent@6.0.2, glob@10.5.0, graceful-fs@4.2.10, idb@7.1.1, inherits@2.0.4, ini@1.3.8, ini@2.0.0, isexe@2.0.0, libsodium-wrappers@0.7.16, libsodium@0.7.16, lru-cache@10.4.3, lru-cache@5.1.1, lru-cache@6.0.0, minimatch@3.1.5, minimatch@5.1.9, minimatch@6.2.3, minimatch@9.0.9, mute-stream@2.0.0, nopt@10.0.1, once@1.4.0, pg-int8@1.0.1, picocolors@1.1.1, proc-log@7.0.0, proto-list@1.2.4, rimraf@5.0.10, semver@6.3.2, semver@7.8.6, setprototypeof@1.2.0, siginfo@2.0.0, signal-exit@3.0.7, signal-exit@4.1.0, split2@4.2.0, test-exclude@7.0.2, which@2.0.2, which@7.0.0, wrappy@1.0.2, write-file-atomic@3.0.3, y18n@5.0.8, yallist@3.1.1, yallist@4.0.0, yaml@2.9.1, yargs-parser@20.2.9, yargs-parser@21.1.1, zod-to-json-schema@3.25.2

### BSD-3-Clause (31)

@protobufjs/aspromise@1.1.2, @protobufjs/base64@1.1.2, @protobufjs/codegen@2.0.5, @protobufjs/eventemitter@1.1.1, @protobufjs/fetch@1.1.1, @protobufjs/float@1.0.2, @protobufjs/path@1.1.2, @protobufjs/pool@1.1.0, @protobufjs/utf8@1.1.2, buffer-equal-constant-time@1.0.1, esquery@1.7.0, fast-uri@3.1.9, heap-js@2.7.3, highlight.js@10.7.3, ieee754@1.2.1, install-artifact-from-github@1.8.1, istanbul-lib-coverage@3.2.2, istanbul-lib-report@3.0.1, istanbul-lib-source-maps@5.0.6, istanbul-reports@3.2.0, moo@0.5.3, protobufjs@7.6.6, qs@6.16.3, qs@6.17.2, re2@1.27.2, serialize-javascript@7.1.5, source-map-js@1.3.0, source-map@0.6.1, source-map@0.8.0, stream-chain@4.4.2, stream-json@3.9.0

### BSD-2-Clause (13)

configstore@5.0.1, eslint-scope@8.4.0, espree@10.4.0, esrecurse@4.3.0, estraverse@5.3.0, esutils@2.0.3, json-schema-typed@8.0.2, regjsparser@1.0.2, stringify-object@3.3.0, terser@5.51.4, update-notifier-cjs@5.1.7, uri-js@4.4.1, webidl-conversions@3.0.1

### BlueOak-1.0.0 (15)

@isaacs/cliui@9.0.0, @isaacs/nonrecursive-glob-match@1.1.0, glob@11.1.0, graceful-fs@4.2.12, isexe@4.0.0, jackspeak@3.4.3, jackspeak@4.2.3, lru-cache@11.6.0, minimatch@10.2.6, minimatch@11.0.13, minipass@7.1.3, package-json-from-dist@1.0.1, path-scurry@1.11.1, path-scurry@2.0.2, tar@8.1.9

### MPL-2.0 (2)

@axe-core/playwright@4.14.1, axe-core@4.14.1

### (BSD-2-Clause OR MIT OR Apache-2.0) (1)

rc@1.2.8

### (MIT OR CC0-1.0) (2)

type-fest@0.16.0, type-fest@0.20.2

### 0BSD (1)

tslib@2.9.1

### BSD (1)

url-template@2.0.8

### CC-BY-4.0 (1)

caniuse-lite@1.0.30001834

### CC0-1.0 (1)

railroad-diagrams@1.0.0

### Python-2.0 (1)

argparse@2.0.1

### Unknown (1)

valid-url@1.0.9

### public domain (1)

deep-freeze@0.0.1
