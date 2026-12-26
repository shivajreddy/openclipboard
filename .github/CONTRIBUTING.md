# Contributing

Small, focused pull requests are easiest to review. For a larger change, open an issue first so we can agree on the approach.

## Layout

| Path | What it holds |
|---|---|
| `src/` | The server in [Blood](https://github.com/anomalyco/blood): `main` (startup and routes), `session` (devices and encrypted requests), `history`, `peer` (desktop to desktop), `desktop` (system clipboard) and unit tests |
| `native/` | Windows and macOS clipboard code, and the Windows icon and version details |
| `web/` | The dashboard. Plain HTML, CSS and JavaScript with no build step |
| `tests/` | End-to-end test of a built app |
| `assets/` | Original artwork, icon and README images |

`web/vendor.js` is generated. Change `src/vendor.js` or the versions in `package.json`, then run `npm ci` and `npm run bundle`. CI rejects a bundle that does not match.

## Build

You need Blood 0.0.23, Git and Clang 16 or newer. The compiler needs a CPU with AVX2.

**Windows x64:** also install Visual Studio's *Desktop development with C++* workload, which includes the Windows SDK. `blood.ps1` finds these and uses compilers from `.tools/` or your PATH.

```powershell
.\blood.ps1 pkg fetch
.\blood.ps1 check
.\blood.ps1 test
.\blood.ps1 build --release --opt s -o ocb.exe
.\ocb.exe
```

`.\package.ps1` builds the release ZIP in `dist/`.

**macOS and Linux:** macOS needs the Xcode Command Line Tools.

```sh
blood pkg fetch
blood check
blood test
blood build --release --opt s -o ocb
./ocb
```

Builds use AVX2 on x64 by default. Set `BLOOD_CPU=generic` for one that runs on older PCs, as the downloads do.

## Test

After building, run `node tests/smoke.mjs` with Node 22 or newer. It starts two copies on ports 47393 and 47395, pairs them with a simulated browser and stops them.

It leaves your clipboard alone. Setting `OCB_TEST_CLIPBOARD=1` also tests copying to and from the system clipboard, which **replaces what you have copied**. CI does this on Windows, macOS and Linux.

## Release

1. Set the version in `package.blood` and `native/openclipboard.rc`.
2. Push a matching tag, such as `v0.2.0`. CI tests every platform, then publishes the downloads.
