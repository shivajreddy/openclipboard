<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.png">
    <img src="assets/logo-light.png" width="430" alt="OpenClipboard">
  </picture>
</p>

<p align="center">
  <b>Copy on one device. Paste on another.</b><br>
  One clipboard for your computers and phones, on a server you run.
</p>

<p align="center">
  <a href="https://github.com/shivajreddy/openclipboard/releases/latest"><img src="https://img.shields.io/github/v/release/shivajreddy/openclipboard?color=3e51d9" alt="Latest release"></a>
  <a href="https://github.com/shivajreddy/openclipboard/actions/workflows/ci.yml"><img src="https://github.com/shivajreddy/openclipboard/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-3e51d9" alt="MIT license"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshot-dark.png">
  <img src="assets/screenshot-light.png" alt="The same shared history open on a desktop and a phone">
</picture>

- **Works like one clipboard.** Copy text on your PC and paste it on your Mac or iPhone, without opening anything.
- **Text, images and files.** Links, code, colors and rich text too, up to 16 MiB each.
- **Shared history.** Search it, pin what matters, clear the rest.
- **Your server, your sign-in.** Use passkeys through [Pocket ID](https://pocket-id.org), or any OpenID Connect provider. No cloud account and no telemetry.
- **Small.** One program of about 2 MB. No database.

## What each device can do

| Device | Connects with | Your copies reach the others | Their copies reach you |
|---|---|---|---|
| Windows, macOS, Linux | `ocb connect` | Automatically | Automatically |
| iPhone, iPad | Web page and two shortcuts | Double tap on the back | Automatically on iOS 27, with a tap on older versions |
| Android and everything else | Web page | Paste, then **Send** | **Copy** |

Automatic sync covers text. Send images and files from the web page.

## Get started

1. **[Set up the server](docs/server.md)** on a computer that stays on. You need an HTTPS address and a sign-in provider.
2. **[Connect your computers](docs/computers.md).** Download OpenClipboard, run `ocb connect https://clip.example.com`, and approve it in your browser.
3. **[Set up your iPhone](docs/iphone.md).** Sign in on the web page and add it to the Home Screen. Two shortcuts make copy and paste automatic.

The server and the desktop app are the same download:

| System | File |
|---|---|
| Windows 10 or 11, x64 | [OpenClipboard-Windows-x64.zip](https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-Windows-x64.zip) |
| macOS 15 or newer, Apple silicon | [OpenClipboard-macOS-arm64.tar.gz](https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-macOS-arm64.tar.gz) |
| Linux, x64 | [OpenClipboard-Linux-x64.tar.gz](https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-Linux-x64.tar.gz) |
| Linux, ARM64 | [OpenClipboard-Linux-arm64.tar.gz](https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-Linux-arm64.tar.gz) |

Linux needs Ubuntu 22.04, Debian 12 or newer, and `curl`. The downloads are not code-signed yet. If you use a browser instead of the commands in the guides, Windows may ask you to choose **More info → Run anyway**, and macOS blocks the program. Keep the `web` folder next to it.

## Good to know

- Everyone who can sign in shares the same clipboard and sees its whole history. Decide who that is in your sign-in provider.
- The history holds 64 items and 64 MiB. The oldest unpinned items drop off first.
- The history lives in the server's memory. A restart clears it, and your devices stay signed in.
- **Pause** stops sharing on every device until you resume.
- Up to 32 devices can be signed in. One that is unused for 90 days is signed out.

## Privacy and security

- **On the way:** everything travels over HTTPS, and OpenClipboard refuses to connect without it.
- **On the server:** the server can read everything you share, so run it on a computer you trust. What you share is never written to disk. Only the list of signed-in devices is, with hashes of their keys.
- **Signing in:** your provider checks who you are. OpenClipboard never sees a password. You approve each computer in the browser and can sign out any device from there.
- **ntfy:** if you turn on automatic paste for an iPhone, an [ntfy](https://ntfy.sh) server learns when there is new text, but not what it says.
- **Passwords:** connected computers send all text you copy. On Windows and macOS, copies that a password manager marks as private are skipped. Not every app marks them, so choose **Pause** when in doubt.

Found a vulnerability? [Report it privately](https://github.com/shivajreddy/openclipboard/security/advisories/new).

## Use it from scripts

Create a key on the web page with **Add a device → Set up shortcuts**, then:

```sh
curl -H "Authorization: Bearer KEY" https://clip.example.com/text                        # print the newest text
curl -H "Authorization: Bearer KEY" --data-binary @notes.txt https://clip.example.com/text   # share text
```

`ocb --help` lists all commands and options.

## Contributing

Bug reports, ideas and pull requests are welcome. The [contributor guide](.github/CONTRIBUTING.md) covers building from source, tests and how the code is laid out. Questions fit best in [Discussions](https://github.com/shivajreddy/openclipboard/discussions).

If OpenClipboard is useful to you, a star helps other people find it.

## License

[MIT](LICENSE). Bundled software is listed in [NOTICE.txt](NOTICE.txt).
