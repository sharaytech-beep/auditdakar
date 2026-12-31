# Licences des composants de production

Relevé du 31/12/2026 (`pnpm licenses list --prod`). Toutes ces licences permettent un usage commercial et la cession du code propre au projet.

Points d'attention :

- `jszip` est utilisé sous licence **MIT** (choix offert par son auteur).
- `sharp` embarque **libvips** (LGPL-3.0), utilisée sans modification comme bibliothèque séparée.
- **Silo**, suite de MinIO (AGPL-3.0), et **ClamAV** (GPL-2.0) sont des programmes distincts, utilisés sans modification : le code du projet n'est pas soumis à ces licences.
- PostgreSQL (licence PostgreSQL), Nginx (BSD-2), Redis 7 (selon la version : BSD-3 ou RSALv2/SSPL ; l'usage interne est permis).
- Police **Poppins** : OFL-1.1.

| Licence                          | Composants |
| -------------------------------- | ---------: |
| MIT                              |        342 |
| Apache-2.0                       |         69 |
| ISC                              |         25 |
| BlueOak-1.0.0                    |          7 |
| BSD-2-Clause                     |          7 |
| BSD-3-Clause                     |          6 |
| OFL-1.1                          |          1 |
| Apache-2.0 AND LGPL-3.0-or-later |          1 |
| Python-2.0                       |          1 |
| PSF-2.0                          |          1 |
| CC-BY-4.0                        |          1 |
| (MIT OR GPL-3.0-or-later)        |          1 |
| MIT-0                            |          1 |
| (MIT AND Zlib)                   |          1 |
| 0BSD                             |          1 |

## Détail

| Composant                                    | Version                                          | Licence                          |
| -------------------------------------------- | ------------------------------------------------ | -------------------------------- |
| @aws-sdk/checksums                           | 3.1003.3                                         | Apache-2.0                       |
| @aws-sdk/client-s3                           | 3.1200.0                                         | Apache-2.0                       |
| @aws-sdk/core                                | 3.982.5                                          | Apache-2.0                       |
| @aws-sdk/credential-provider-env             | 3.972.94                                         | Apache-2.0                       |
| @aws-sdk/credential-provider-http            | 3.973.5                                          | Apache-2.0                       |
| @aws-sdk/credential-provider-ini             | 3.974.5                                          | Apache-2.0                       |
| @aws-sdk/credential-provider-login           | 3.973.5                                          | Apache-2.0                       |
| @aws-sdk/credential-provider-node            | 3.973.5                                          | Apache-2.0                       |
| @aws-sdk/credential-provider-process         | 3.972.94                                         | Apache-2.0                       |
| @aws-sdk/credential-provider-sso             | 3.974.5                                          | Apache-2.0                       |
| @aws-sdk/credential-provider-web-identity    | 3.973.5                                          | Apache-2.0                       |
| @aws-sdk/middleware-sdk-s3                   | 3.972.102                                        | Apache-2.0                       |
| @aws-sdk/nested-clients                      | 3.998.13                                         | Apache-2.0                       |
| @aws-sdk/s3-request-presigner                | 3.1200.0                                         | Apache-2.0                       |
| @aws-sdk/signature-v4-multi-region           | 3.996.56                                         | Apache-2.0                       |
| @aws-sdk/token-providers                     | 3.1200.0                                         | Apache-2.0                       |
| @aws-sdk/types                               | 3.975.3                                          | Apache-2.0                       |
| @aws-sdk/xml-builder                         | 3.972.47                                         | Apache-2.0                       |
| @aws/lambda-invoke-store                     | 0.3.0                                            | Apache-2.0                       |
| @babel/code-frame                            | 7.29.20                                          | MIT                              |
| @babel/compat-data                           | 7.29.17                                          | MIT                              |
| @babel/core                                  | 7.29.21                                          | MIT                              |
| @babel/generator                             | 7.29.21                                          | MIT                              |
| @babel/helper-compilation-targets            | 7.29.17                                          | MIT                              |
| @babel/helper-globals                        | 7.29.17                                          | MIT                              |
| @babel/helper-module-imports                 | 7.29.17                                          | MIT                              |
| @babel/helper-module-transforms              | 7.29.20                                          | MIT                              |
| @babel/helper-string-parser                  | 7.29.20                                          | MIT                              |
| @babel/helper-validator-identifier           | 7.29.20                                          | MIT                              |
| @babel/helper-validator-option               | 7.29.17                                          | MIT                              |
| @babel/helpers                               | 7.29.20                                          | MIT                              |
| @babel/parser                                | 7.29.21                                          | MIT                              |
| @babel/template                              | 7.29.17                                          | MIT                              |
| @babel/traverse                              | 7.29.20                                          | MIT                              |
| @babel/types                                 | 7.29.20                                          | MIT                              |
| @borewit/text-codec                          | 1.0.0                                            | MIT                              |
| @eslint-community/eslint-utils               | 4.10.1                                           | MIT                              |
| @eslint-community/regexpp                    | 4.12.4                                           | MIT                              |
| @eslint/config-array                         | 0.21.2                                           | Apache-2.0                       |
| @eslint/config-helpers                       | 0.4.2                                            | Apache-2.0                       |
| @eslint/core                                 | 0.17.0                                           | Apache-2.0                       |
| @eslint/eslintrc                             | 3.3.7                                            | MIT                              |
| @eslint/js                                   | 9.39.5                                           | MIT                              |
| @eslint/object-schema                        | 2.1.7                                            | Apache-2.0                       |
| @eslint/plugin-kit                           | 0.4.1                                            | Apache-2.0                       |
| @fast-csv/format                             | 4.3.5                                            | MIT                              |
| @fast-csv/parse                              | 4.3.6                                            | MIT                              |
| @fontsource/poppins                          | 6.0.0                                            | OFL-1.1                          |
| @humanfs/core                                | 0.19.2                                           | Apache-2.0                       |
| @humanfs/node                                | 0.16.8                                           | Apache-2.0                       |
| @humanfs/types                               | 0.15.0                                           | Apache-2.0                       |
| @humanwhocodes/module-importer               | 1.0.1                                            | Apache-2.0                       |
| @humanwhocodes/retry                         | 0.4.3                                            | Apache-2.0                       |
| @img/colour                                  | 1.1.0                                            | MIT                              |
| @img/sharp-win32-x64                         | 0.35.6                                           | Apache-2.0 AND LGPL-3.0-or-later |
| @ioredis/commands                            | 1.10.0                                           | MIT                              |
| @isaacs/nonrecursive-glob-match              | 1.1.14                                           | BlueOak-1.0.0                    |
| @jridgewell/gen-mapping                      | 0.3.13                                           | MIT                              |
| @jridgewell/remapping                        | 2.3.5                                            | MIT                              |
| @jridgewell/resolve-uri                      | 3.1.3                                            | MIT                              |
| @jridgewell/sourcemap-codec                  | 1.6.0                                            | MIT                              |
| @jridgewell/trace-mapping                    | 0.3.31                                           | MIT                              |
| @lukeed/csprng                               | 1.1.0                                            | MIT                              |
| @microsoft/tsdoc                             | 0.17.1                                           | MIT                              |
| @msgpackr-extract/msgpackr-extract-win32-x64 | 3.0.7                                            | MIT                              |
| @nestjs/common                               | 11.2.16                                          | MIT                              |
| @nestjs/core                                 | 11.2.16                                          | MIT                              |
| @nestjs/mapped-types                         | 2.1.1                                            | MIT                              |
| @nestjs/platform-express                     | 11.2.16                                          | MIT                              |
| @nestjs/swagger                              | 11.4.8                                           | MIT                              |
| @next/env                                    | 15.5.31                                          | MIT                              |
| @next/eslint-plugin-next                     | 15.5.31                                          | MIT                              |
| @next/swc-win32-x64-msvc                     | 15.5.31                                          | MIT                              |
| @node-rs/argon2                              | 2.2.2                                            | MIT                              |
| @node-rs/argon2-win32-x64-msvc               | 2.2.2                                            | MIT                              |
| @nodelib/fs.scandir                          | 2.1.5                                            | MIT                              |
| @nodelib/fs.stat                             | 2.0.5                                            | MIT                              |
| @nodelib/fs.walk                             | 1.2.8                                            | MIT                              |
| @playwright/test                             | 1.65.2                                           | Apache-2.0                       |
| @prisma/client                               | 6.19.3                                           | Apache-2.0                       |
| @prisma/config                               | 6.19.3                                           | Apache-2.0                       |
| @prisma/debug                                | 6.19.3                                           | Apache-2.0                       |
| @prisma/engines                              | 6.19.3                                           | Apache-2.0                       |
| @prisma/engines-version                      | 7.1.1-3.c2990dca591cba766e3b7ef5d9e8a84796e47ab7 | Apache-2.0                       |
| @prisma/fetch-engine                         | 6.19.3                                           | Apache-2.0                       |
| @prisma/get-platform                         | 6.19.3                                           | Apache-2.0                       |
| @scarf/scarf                                 | 1.4.0                                            | Apache-2.0                       |
| @smithy/core                                 | 3.44.0                                           | Apache-2.0                       |
| @smithy/credential-provider-imds             | 4.6.1                                            | Apache-2.0                       |
| @smithy/fetch-http-handler                   | 5.8.1                                            | Apache-2.0                       |
| @smithy/node-http-handler                    | 4.14.3                                           | Apache-2.0                       |
| @smithy/signature-v4                         | 5.8.0                                            | Apache-2.0                       |
| @smithy/types                                | 4.22.0                                           | Apache-2.0                       |
| @standard-schema/spec                        | 1.1.0                                            | MIT                              |
| @swc/helpers                                 | 0.5.15                                           | Apache-2.0                       |
| @tokenizer/inflate                           | 0.4.1                                            | MIT                              |
| @tokenizer/token                             | 1.0.0                                            | MIT                              |
| @types/estree                                | 1.0.11                                           | MIT                              |
| @types/json-schema                           | 7.0.15                                           | MIT                              |
| @types/node                                  | 14.18.63, 22.20.8                                | MIT                              |
| @types/react                                 | 19.3.4                                           | MIT                              |
| @typescript-eslint/eslint-plugin             | 8.79.0                                           | MIT                              |
| @typescript-eslint/parser                    | 8.79.0                                           | MIT                              |
| @typescript-eslint/project-service           | 8.79.0                                           | MIT                              |
| @typescript-eslint/scope-manager             | 8.79.0                                           | MIT                              |
| @typescript-eslint/tsconfig-utils            | 8.79.0                                           | MIT                              |
| @typescript-eslint/type-utils                | 8.79.0                                           | MIT                              |
| @typescript-eslint/types                     | 8.79.0                                           | MIT                              |
| @typescript-eslint/typescript-estree         | 8.79.0                                           | MIT                              |
| @typescript-eslint/utils                     | 8.79.0                                           | MIT                              |
| @typescript-eslint/visitor-keys              | 8.79.0                                           | MIT                              |
| abort-controller                             | 3.0.0                                            | MIT                              |
| accepts                                      | 2.0.0                                            | MIT                              |
| acorn                                        | 8.19.2                                           | MIT                              |
| acorn-jsx                                    | 5.3.2                                            | MIT                              |
| ajv                                          | 6.15.1                                           | MIT                              |
| ansi-regex                                   | 5.0.1                                            | MIT                              |
| ansi-styles                                  | 4.3.0                                            | MIT                              |
| append-field                                 | 1.0.0                                            | MIT                              |
| archiver                                     | 5.3.2, 7.0.1                                     | MIT                              |
| archiver-utils                               | 2.1.0, 3.0.4, 5.0.2                              | MIT                              |
| argparse                                     | 2.0.1                                            | Python-2.0                       |
| argparse                                     | 3.0.5                                            | PSF-2.0                          |
| async                                        | 3.2.6                                            | MIT                              |
| async-function                               | 1.0.0                                            | MIT                              |
| async-generator-function                     | 1.0.0                                            | MIT                              |
| b4a                                          | 1.9.1                                            | Apache-2.0                       |
| balanced-match                               | 1.0.2, 4.0.4                                     | MIT                              |
| bare-buffer                                  | 3.7.4                                            | Apache-2.0                       |
| bare-events                                  | 2.10.3                                           | Apache-2.0                       |
| bare-fs                                      | 4.10.0                                           | Apache-2.0                       |
| bare-path                                    | 3.1.3                                            | Apache-2.0                       |
| bare-stream                                  | 2.13.5                                           | Apache-2.0                       |
| bare-url                                     | 2.7.0                                            | Apache-2.0                       |
| base64-js                                    | 1.5.1                                            | MIT                              |
| baseline-browser-mapping                     | 2.11.46                                          | Apache-2.0                       |
| bl                                           | 4.1.0                                            | MIT                              |
| bluebird                                     | 3.7.2                                            | MIT                              |
| body-parser                                  | 2.4.0                                            | MIT                              |
| bowser                                       | 2.15.1                                           | MIT                              |
| brace-expansion                              | 1.1.22, 2.1.8, 5.1.6                             | MIT                              |
| braces                                       | 3.0.3                                            | MIT                              |
| browserslist                                 | 4.30.0                                           | MIT                              |
| buffer                                       | 5.7.1, 6.0.3                                     | MIT                              |
| buffer-crc32                                 | 0.2.13, 1.0.0                                    | MIT                              |
| bullmq                                       | 5.81.6                                           | MIT                              |
| busboy                                       | 1.6.0                                            | MIT                              |
| bytes                                        | 3.1.2                                            | MIT                              |
| c12                                          | 3.1.0                                            | MIT                              |
| call-bind-apply-helpers                      | 1.0.2                                            | MIT                              |
| call-bound                                   | 1.0.4                                            | MIT                              |
| callsites                                    | 3.1.0                                            | MIT                              |
| camelcase                                    | 5.3.1                                            | MIT                              |
| caniuse-lite                                 | 1.0.30001835                                     | CC-BY-4.0                        |
| chalk                                        | 4.1.2                                            | MIT                              |
| chokidar                                     | 4.0.3                                            | MIT                              |
| citty                                        | 0.1.6, 0.2.2                                     | MIT                              |
| client-only                                  | 0.0.1                                            | MIT                              |
| cliui                                        | 6.0.0                                            | ISC                              |
| cluster-key-slot                             | 1.1.1                                            | Apache-2.0                       |
| color-convert                                | 2.0.1                                            | MIT                              |
| color-name                                   | 1.1.4                                            | MIT                              |
| compress-commons                             | 4.1.2, 6.0.2                                     | MIT                              |
| concat-map                                   | 0.0.1                                            | MIT                              |
| confbox                                      | 0.2.4, 0.3.2                                     | MIT                              |
| consola                                      | 3.4.2                                            | MIT                              |
| content-disposition                          | 1.1.0                                            | MIT                              |
| content-type                                 | 1.0.5, 2.1.0                                     | MIT                              |
| convert-source-map                           | 2.0.0                                            | MIT                              |
| cookie                                       | 0.7.2                                            | MIT                              |
| cookie-parser                                | 1.4.7                                            | MIT                              |
| cookie-signature                             | 1.0.6, 1.2.2                                     | MIT                              |
| core-util-is                                 | 1.0.3                                            | MIT                              |
| cors                                         | 2.8.6                                            | MIT                              |
| crc-32                                       | 1.2.2                                            | Apache-2.0                       |
| crc32-stream                                 | 4.0.3, 6.0.0                                     | MIT                              |
| cron-parser                                  | 4.9.0                                            | MIT                              |
| cross-spawn                                  | 7.1.2                                            | MIT                              |
| csstype                                      | 3.2.4                                            | MIT                              |
| dayjs                                        | 1.11.23                                          | MIT                              |
| debug                                        | 4.4.3                                            | MIT                              |
| decamelize                                   | 1.2.0                                            | MIT                              |
| deep-is                                      | 0.1.4                                            | MIT                              |
| deepmerge-ts                                 | 8.0.3                                            | BSD-3-Clause                     |
| defu                                         | 6.1.7                                            | MIT                              |
| denque                                       | 2.1.0                                            | Apache-2.0                       |
| depd                                         | 2.0.0                                            | MIT                              |
| destr                                        | 2.0.5                                            | MIT                              |
| detect-libc                                  | 2.1.2                                            | Apache-2.0                       |
| dijkstrajs                                   | 1.0.3                                            | MIT                              |
| dotenv                                       | 16.6.1, 18.0.10                                  | BSD-2-Clause                     |
| dunder-proto                                 | 1.0.1                                            | MIT                              |
| duplexer2                                    | 0.1.4                                            | BSD-3-Clause                     |
| ee-first                                     | 1.1.1                                            | MIT                              |
| effect                                       | 3.22.6                                           | MIT                              |
| electron-to-chromium                         | 1.5.516                                          | ISC                              |
| emoji-regex                                  | 8.0.0                                            | MIT                              |
| empathic                                     | 2.0.0                                            | MIT                              |
| encodeurl                                    | 2.0.3                                            | MIT                              |
| end-of-stream                                | 1.4.5                                            | MIT                              |
| es-define-property                           | 1.0.1                                            | MIT                              |
| es-errors                                    | 1.3.0                                            | MIT                              |
| es-object-atoms                              | 1.1.2                                            | MIT                              |
| escalade                                     | 3.2.0                                            | MIT                              |
| escape-html                                  | 1.0.3                                            | MIT                              |
| escape-string-regexp                         | 4.0.0                                            | MIT                              |
| eslint                                       | 9.39.5                                           | MIT                              |
| eslint-config-prettier                       | 10.2.0                                           | MIT                              |
| eslint-plugin-react-hooks                    | 7.1.1                                            | MIT                              |
| eslint-scope                                 | 8.4.0                                            | BSD-2-Clause                     |
| eslint-visitor-keys                          | 3.4.3, 4.2.1, 5.0.1                              | Apache-2.0                       |
| espree                                       | 10.4.0                                           | BSD-2-Clause                     |
| esquery                                      | 1.7.0                                            | BSD-3-Clause                     |
| esrecurse                                    | 4.3.0                                            | BSD-2-Clause                     |
| estraverse                                   | 5.3.0                                            | BSD-2-Clause                     |
| esutils                                      | 2.0.3                                            | BSD-2-Clause                     |
| etag                                         | 1.8.1                                            | MIT                              |
| event-target-shim                            | 5.0.1                                            | MIT                              |
| events                                       | 3.3.0                                            | MIT                              |
| events-universal                             | 1.0.1                                            | Apache-2.0                       |
| exceljs                                      | 4.4.0                                            | MIT                              |
| express                                      | 5.2.1                                            | MIT                              |
| exsolve                                      | 1.3.1                                            | MIT                              |
| fast-check                                   | 3.23.2                                           | MIT                              |
| fast-csv                                     | 4.3.6                                            | MIT                              |
| fast-deep-equal                              | 3.1.5                                            | MIT                              |
| fast-fifo                                    | 1.3.2                                            | MIT                              |
| fast-glob                                    | 3.3.1                                            | MIT                              |
| fast-json-stable-stringify                   | 2.1.0                                            | MIT                              |
| fast-levenshtein                             | 2.0.6                                            | MIT                              |
| fast-safe-stringify                          | 2.1.1                                            | MIT                              |
| fastq                                        | 1.20.5                                           | ISC                              |
| fdir                                         | 6.5.0                                            | MIT                              |
| file-entry-cache                             | 8.0.0                                            | MIT                              |
| file-type                                    | 21.3.4                                           | MIT                              |
| fill-range                                   | 7.1.1                                            | MIT                              |
| finalhandler                                 | 2.1.1                                            | MIT                              |
| find-up                                      | 4.1.0, 5.0.0                                     | MIT                              |
| flat-cache                                   | 4.0.1                                            | MIT                              |
| flatted                                      | 3.6.1                                            | ISC                              |
| forwarded                                    | 0.2.0                                            | MIT                              |
| fresh                                        | 2.0.0                                            | MIT                              |
| fs-constants                                 | 1.0.0                                            | MIT                              |
| fs-extra                                     | 11.3.1                                           | MIT                              |
| function-bind                                | 1.1.2                                            | MIT                              |
| generator-function                           | 2.0.1                                            | MIT                              |
| gensync                                      | 1.0.0-beta.2                                     | MIT                              |
| get-caller-file                              | 2.0.5                                            | ISC                              |
| get-intrinsic                                | 1.3.2                                            | MIT                              |
| get-proto                                    | 1.0.1                                            | MIT                              |
| giget                                        | 2.0.0                                            | MIT                              |
| glob                                         | 14.0.9                                           | BlueOak-1.0.0                    |
| glob-parent                                  | 5.1.2, 6.0.2                                     | ISC                              |
| globals                                      | 14.0.0                                           | MIT                              |
| gopd                                         | 1.2.0                                            | MIT                              |
| graceful-fs                                  | 4.2.12                                           | BlueOak-1.0.0                    |
| has-flag                                     | 4.0.0                                            | MIT                              |
| has-symbols                                  | 1.1.0                                            | MIT                              |
| hasown                                       | 2.0.4                                            | MIT                              |
| helmet                                       | 9.0.0                                            | MIT                              |
| hermes-estree                                | 0.25.1                                           | MIT                              |
| hermes-parser                                | 0.25.1                                           | MIT                              |
| http-errors                                  | 2.0.1                                            | MIT                              |
| iconv-lite                                   | 0.7.4                                            | MIT                              |
| ieee754                                      | 1.2.1                                            | BSD-3-Clause                     |
| ignore                                       | 5.3.2, 7.0.18                                    | MIT                              |
| immediate                                    | 3.0.6                                            | MIT                              |
| import-fresh                                 | 3.3.1                                            | MIT                              |
| imurmurhash                                  | 0.1.4                                            | MIT                              |
| inherits                                     | 2.0.4                                            | ISC                              |
| ioredis                                      | 5.11.1                                           | MIT                              |
| ipaddr.js                                    | 1.9.1                                            | MIT                              |
| is-extglob                                   | 2.1.1                                            | MIT                              |
| is-fullwidth-code-point                      | 3.0.0                                            | MIT                              |
| is-glob                                      | 4.0.3                                            | MIT                              |
| is-number                                    | 7.0.0                                            | MIT                              |
| is-promise                                   | 4.0.0                                            | MIT                              |
| is-stream                                    | 2.0.1                                            | MIT                              |
| isarray                                      | 1.0.0                                            | MIT                              |
| isexe                                        | 2.0.0                                            | ISC                              |
| iterare                                      | 1.2.1                                            | ISC                              |
| jiti                                         | 2.7.0                                            | MIT                              |
| js-tokens                                    | 4.0.0                                            | MIT                              |
| js-yaml                                      | 4.3.3, 5.5.0                                     | MIT                              |
| jsesc                                        | 3.1.0                                            | MIT                              |
| json-buffer                                  | 3.0.1                                            | MIT                              |
| json-schema-traverse                         | 0.4.1                                            | MIT                              |
| json-stable-stringify-without-jsonify        | 1.0.1                                            | MIT                              |
| json5                                        | 2.2.3                                            | MIT                              |
| jsonfile                                     | 6.2.1                                            | MIT                              |
| jszip                                        | 3.10.2                                           | (MIT OR GPL-3.0-or-later)        |
| keyv                                         | 4.5.4                                            | MIT                              |
| lazystream                                   | 1.0.1                                            | MIT                              |
| levn                                         | 0.4.1                                            | MIT                              |
| lie                                          | 3.3.0                                            | MIT                              |
| load-esm                                     | 1.0.3                                            | MIT                              |
| locate-path                                  | 5.0.0, 6.0.0                                     | MIT                              |
| lodash                                       | 4.18.1                                           | MIT                              |
| lodash.defaults                              | 4.2.0                                            | MIT                              |
| lodash.difference                            | 4.5.0                                            | MIT                              |
| lodash.escaperegexp                          | 4.1.2                                            | MIT                              |
| lodash.flatten                               | 4.4.0                                            | MIT                              |
| lodash.groupby                               | 4.6.0                                            | MIT                              |
| lodash.isboolean                             | 3.0.3                                            | MIT                              |
| lodash.isequal                               | 4.5.0                                            | MIT                              |
| lodash.isfunction                            | 3.0.9                                            | MIT                              |
| lodash.isnil                                 | 4.0.0                                            | MIT                              |
| lodash.isplainobject                         | 4.0.6                                            | MIT                              |
| lodash.isundefined                           | 3.0.1                                            | MIT                              |
| lodash.merge                                 | 4.6.2                                            | MIT                              |
| lodash.union                                 | 4.6.0                                            | MIT                              |
| lodash.uniq                                  | 4.5.0                                            | MIT                              |
| lru-cache                                    | 11.6.8                                           | BlueOak-1.0.0                    |
| lru-cache                                    | 5.1.1                                            | ISC                              |
| lucide-react                                 | 1.97.0                                           | ISC                              |
| luxon                                        | 3.7.2                                            | MIT                              |
| math-intrinsics                              | 1.1.0                                            | MIT                              |
| media-typer                                  | 0.3.0, 1.1.1                                     | MIT                              |
| merge-descriptors                            | 2.0.0                                            | MIT                              |
| merge2                                       | 1.4.1                                            | MIT                              |
| micromatch                                   | 4.0.8                                            | MIT                              |
| mime-db                                      | 1.52.0, 1.54.0                                   | MIT                              |
| mime-types                                   | 2.1.35, 3.0.2                                    | MIT                              |
| minimatch                                    | 11.0.31                                          | BlueOak-1.0.0                    |
| minimatch                                    | 3.1.5, 5.1.9                                     | ISC                              |
| minipass                                     | 7.1.3                                            | BlueOak-1.0.0                    |
| ms                                           | 2.1.3                                            | MIT                              |
| msgpackr                                     | 2.0.5                                            | MIT                              |
| msgpackr-extract                             | 3.0.7                                            | MIT                              |
| multer                                       | 2.5.0                                            | MIT                              |
| nanoid                                       | 3.3.20                                           | MIT                              |
| natural-compare                              | 1.4.0                                            | MIT                              |
| negotiator                                   | 1.1.0                                            | MIT                              |
| next                                         | 15.5.31                                          | MIT                              |
| node-abort-controller                        | 3.1.1                                            | MIT                              |
| node-fetch-native                            | 1.6.7                                            | MIT                              |
| node-gyp-build-optional-packages             | 5.2.2                                            | MIT                              |
| node-int64                                   | 0.4.0                                            | MIT                              |
| node-releases                                | 2.0.71                                           | MIT                              |
| nodemailer                                   | 10.6.11                                          | MIT-0                            |
| normalize-path                               | 3.0.0                                            | MIT                              |
| nypm                                         | 0.6.12                                           | MIT                              |
| object-assign                                | 4.1.1                                            | MIT                              |
| object-inspect                               | 1.14.0                                           | MIT                              |
| ohash                                        | 2.0.12                                           | MIT                              |
| on-finished                                  | 2.4.2                                            | MIT                              |
| once                                         | 1.4.0                                            | ISC                              |
| optionator                                   | 0.9.4                                            | MIT                              |
| p-limit                                      | 2.3.0, 3.1.0                                     | MIT                              |
| p-locate                                     | 4.1.0, 5.0.0                                     | MIT                              |
| p-try                                        | 2.2.0                                            | MIT                              |
| pako                                         | 1.0.11                                           | (MIT AND Zlib)                   |
| parent-module                                | 1.0.1                                            | MIT                              |
| parseurl                                     | 1.3.3                                            | MIT                              |
| path-exists                                  | 4.0.0                                            | MIT                              |
| path-key                                     | 3.1.1                                            | MIT                              |
| path-scurry                                  | 3.0.3                                            | BlueOak-1.0.0                    |
| path-to-regexp                               | 8.4.2                                            | MIT                              |
| pathe                                        | 2.0.3                                            | MIT                              |
| perfect-debounce                             | 1.0.0                                            | MIT                              |
| picocolors                                   | 1.1.1                                            | ISC                              |
| picomatch                                    | 2.3.2, 4.0.7                                     | MIT                              |
| pkg-types                                    | 2.4.0                                            | MIT                              |
| playwright                                   | 1.65.2                                           | Apache-2.0                       |
| playwright-core                              | 1.65.2                                           | Apache-2.0                       |
| pngjs                                        | 5.0.0                                            | MIT                              |
| postcss                                      | 8.5.35                                           | MIT                              |
| prelude-ls                                   | 1.2.1                                            | MIT                              |
| prisma                                       | 6.19.3                                           | Apache-2.0                       |
| process                                      | 0.11.10                                          | MIT                              |
| process-nextick-args                         | 2.0.1                                            | MIT                              |
| proxy-addr                                   | 2.0.8                                            | MIT                              |
| punycode                                     | 2.3.1                                            | MIT                              |
| pure-rand                                    | 6.1.0                                            | MIT                              |
| qrcode                                       | 1.5.4                                            | MIT                              |
| qs                                           | 6.17.2                                           | BSD-3-Clause                     |
| queue-microtask                              | 1.2.3                                            | MIT                              |
| range-parser                                 | 1.3.0                                            | MIT                              |
| raw-body                                     | 3.0.2                                            | MIT                              |
| rc9                                          | 2.1.2                                            | MIT                              |
| react                                        | 19.3.1                                           | MIT                              |
| react-dom                                    | 19.3.1                                           | MIT                              |
| readable-stream                              | 2.3.8, 3.6.2, 4.8.0                              | MIT                              |
| readdir-glob                                 | 1.1.3                                            | Apache-2.0                       |
| readdirp                                     | 4.1.2                                            | MIT                              |
| redis-errors                                 | 1.2.0                                            | MIT                              |
| redis-parser                                 | 3.0.0                                            | MIT                              |
| reflect-metadata                             | 0.2.2                                            | Apache-2.0                       |
| require-directory                            | 2.1.1                                            | MIT                              |
| require-main-filename                        | 2.0.0                                            | ISC                              |
| resolve-from                                 | 4.0.0                                            | MIT                              |
| reusify                                      | 1.1.0                                            | MIT                              |
| router                                       | 2.3.0                                            | MIT                              |
| run-parallel                                 | 1.2.0                                            | MIT                              |
| rxjs                                         | 7.8.2                                            | Apache-2.0                       |
| safe-buffer                                  | 5.1.2, 5.2.1                                     | MIT                              |
| safer-buffer                                 | 2.1.2                                            | MIT                              |
| saxes                                        | 5.0.1                                            | ISC                              |
| scheduler                                    | 0.28.0                                           | MIT                              |
| semver                                       | 6.3.2, 7.8.6                                     | ISC                              |
| send                                         | 1.2.1                                            | MIT                              |
| serve-static                                 | 2.2.1                                            | MIT                              |
| set-blocking                                 | 2.0.0                                            | ISC                              |
| setimmediate                                 | 1.0.5                                            | MIT                              |
| setprototypeof                               | 1.2.0                                            | ISC                              |
| sharp                                        | 0.35.6                                           | Apache-2.0                       |
| shebang-command                              | 2.0.0                                            | MIT                              |
| shebang-regex                                | 3.0.0                                            | MIT                              |
| side-channel                                 | 1.1.1                                            | MIT                              |
| side-channel-list                            | 1.0.1                                            | MIT                              |
| side-channel-map                             | 1.0.1                                            | MIT                              |
| side-channel-weakmap                         | 1.0.2                                            | MIT                              |
| source-map-js                                | 1.3.0                                            | BSD-3-Clause                     |
| standard-as-callback                         | 2.1.0                                            | MIT                              |
| statuses                                     | 2.0.2                                            | MIT                              |
| streamsearch                                 | 1.1.0                                            | MIT                              |
| streamx                                      | 2.28.1                                           | MIT                              |
| string-width                                 | 4.2.3                                            | MIT                              |
| string_decoder                               | 1.1.1, 1.4.0                                     | MIT                              |
| strip-ansi                                   | 6.0.1                                            | MIT                              |
| strip-json-comments                          | 3.1.1                                            | MIT                              |
| strtok3                                      | 10.11.0                                          | MIT                              |
| styled-jsx                                   | 5.1.6                                            | MIT                              |
| supports-color                               | 7.2.0                                            | MIT                              |
| swagger-ui-dist                              | 5.34.1                                           | Apache-2.0                       |
| tar-stream                                   | 2.2.0, 3.3.0                                     | MIT                              |
| teex                                         | 1.0.1                                            | MIT                              |
| text-decoder                                 | 1.2.7                                            | Apache-2.0                       |
| tinyexec                                     | 1.6.0                                            | MIT                              |
| tinyglobby                                   | 0.2.17                                           | MIT                              |
| tmp                                          | 0.2.7                                            | MIT                              |
| to-regex-range                               | 5.0.1                                            | MIT                              |
| toidentifier                                 | 1.0.1                                            | MIT                              |
| token-types                                  | 6.2.2                                            | MIT                              |
| ts-api-utils                                 | 2.5.1                                            | MIT                              |
| tslib                                        | 2.8.1, 2.9.1                                     | 0BSD                             |
| type-check                                   | 0.4.0                                            | MIT                              |
| type-is                                      | 1.6.18, 2.1.0                                    | MIT                              |
| typescript                                   | 5.9.3                                            | Apache-2.0                       |
| typescript-eslint                            | 8.79.0                                           | MIT                              |
| uid                                          | 2.0.2                                            | MIT                              |
| uint8array-extras                            | 1.6.0                                            | MIT                              |
| undici-types                                 | 6.21.0                                           | MIT                              |
| universalify                                 | 2.0.1                                            | MIT                              |
| unpipe                                       | 1.0.0                                            | MIT                              |
| unzipper                                     | 0.12.5                                           | MIT                              |
| update-browserslist-db                       | 1.4.1                                            | MIT                              |
| uri-js                                       | 4.4.1                                            | BSD-2-Clause                     |
| util-deprecate                               | 1.0.2                                            | MIT                              |
| uuid                                         | 11.1.1                                           | MIT                              |
| vary                                         | 1.1.2                                            | MIT                              |
| which                                        | 2.0.2                                            | ISC                              |
| which-module                                 | 2.0.1                                            | ISC                              |
| word-wrap                                    | 1.2.5                                            | MIT                              |
| wrap-ansi                                    | 6.2.0                                            | MIT                              |
| wrappy                                       | 1.0.2                                            | ISC                              |
| xmlchars                                     | 2.2.0                                            | MIT                              |
| y18n                                         | 4.0.3                                            | ISC                              |
| yallist                                      | 3.1.1                                            | ISC                              |
| yargs                                        | 15.4.1                                           | MIT                              |
| yargs-parser                                 | 18.1.3                                           | ISC                              |
| yocto-queue                                  | 0.1.0                                            | MIT                              |
| zip-stream                                   | 4.1.1, 6.0.1                                     | MIT                              |
| zod                                          | 4.6.7                                            | MIT                              |
| zod-validation-error                         | 4.0.2                                            | MIT                              |
