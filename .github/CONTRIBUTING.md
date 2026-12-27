# Contributing

Small, focused pull requests are easiest to review. For a larger change, open an issue first so we can agree on the approach.

## Layout

| Path | What it holds |
|---|---|
| `src/` | The program, in [Blood](https://github.com/anomalyco/blood) |
| `src/main.blood` | Command line and startup |
| `src/server.blood`, `session.blood`, `history.blood`, `login.blood` | `ocb serve`: routes, signed-in devices and their requests, the clipboard's history, OpenID Connect |
| `src/client.blood`, `desktop.blood` | `ocb connect`: following the server, the system clipboard |
| `src/curl.blood` | Outgoing requests of both |
| `src/tests.blood` | Unit tests |
| `native/` | Windows and macOS clipboard code, and the Windows icon and version details |
| `web/` | The web page. Plain HTML, CSS and JavaScript with no build step |
| `tests/` | End-to-end test of a built program |
| `docs/` | Setup guides |
| `assets/` | Original artwork, icon and README images |

## Build

You need Blood 0.0.23, Git and Clang 16 or newer. The compiler needs an ARM64 CPU or an x64 one with AVX2.

**Windows x64:** also install Visual Studio's *Desktop development with C++* workload, which includes the Windows SDK. `blood.ps1` finds these and uses compilers from `.tools/` or your PATH.

```powershell
.\blood.ps1 pkg fetch
.\blood.ps1 check
.\blood.ps1 test
.\blood.ps1 build --release --opt s -o ocb.exe
```

`.\package.ps1` builds the release ZIP in `dist/`.

**macOS and Linux:** macOS needs the Xcode Command Line Tools.

```sh
blood pkg fetch
blood check
blood test
blood build --release --opt s -o ocb
```

Builds use AVX2 on x64 by default. Set `BLOOD_CPU=generic` for one that runs on older PCs, as the downloads do.

## Try it

You can run a server without HTTPS on your own computer. Any OpenID Connect provider works, including a local [Pocket ID](https://pocket-id.org).

```sh
./ocb serve --url=http://localhost:47381 --issuer=http://localhost:1411 --client-id=CLIENT_ID --data=./data
./ocb connect http://localhost:47381
```

## Test

After building, run `node tests/smoke.mjs` with Node 22 or newer. It starts a server on port 47393 with a stand-in for the sign-in provider on 47391, uses it like browsers, an iPhone and a computer would, and stops everything again.

It leaves your clipboard alone. Setting `OCB_TEST_CLIPBOARD=1` also tests copying to and from the system clipboard, which **replaces what you have copied**. CI does this on Windows, macOS and Linux.

Microsoft Defender sometimes mistakes the freshly built unit test program for malware. `.\blood.ps1 test --engine vm` runs most tests without building one, and CI runs them all.

## Release

1. Set the version in `package.blood`, `src/main.blood` and `native/openclipboard.rc`.
2. Push a matching tag, such as `v0.3.0`. CI tests every platform, then publishes the downloads.
