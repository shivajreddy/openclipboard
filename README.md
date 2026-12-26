<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.png">
    <img src="assets/logo-light.png" width="430" alt="OpenClipboard">
  </picture>
</p>

<p align="center">
  <b>Copy on one device. Paste on another.</b><br>
  A shared clipboard for your computers and phones, over your own Wi-Fi. No cloud, no account.
</p>

<p align="center">
  <a href="https://github.com/shivajreddy/openclipboard/releases/latest"><img src="https://img.shields.io/github/v/release/shivajreddy/openclipboard?color=3e51d9" alt="Latest release"></a>
  <a href="https://github.com/shivajreddy/openclipboard/actions/workflows/ci.yml"><img src="https://github.com/shivajreddy/openclipboard/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/shivajreddy/openclipboard?color=3e51d9" alt="MIT license"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshot-dark.png">
  <img src="assets/screenshot-light.png" alt="The same shared history open on a desktop and a phone">
</picture>

- **Text, images and files.** Links, code, colors and rich text too, up to 16 MiB each.
- **Nothing to install on your phone.** Scan a QR code and use the browser.
- **Automatic sync between desktops.** Copy text on one computer and paste it on the other. Off until you turn it on.
- **Shared history.** Search it, pin what matters, clear the rest. It stays in memory and is gone when you stop the app.
- **Private to your network.** No server in the middle, no sign-up, no telemetry.

> [!WARNING]
> **OpenClipboard is experimental.** Use it on a network you trust and keep passwords out of it. The page loads over plain HTTP, and the encryption library has not been audited. [What that means](#privacy-and-security)

## Download

| System | File |
|---|---|
| Windows 10 or 11, x64 | [OpenClipboard-Windows-x64.zip](https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-Windows-x64.zip) |
| macOS 15 or newer, Apple silicon | [OpenClipboard-macOS-arm64.tar.gz](https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-macOS-arm64.tar.gz) |
| Linux, x64 (Ubuntu 22.04, Debian 12 or newer) | [OpenClipboard-Linux-x64.tar.gz](https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-Linux-x64.tar.gz) |

**Windows:** extract the ZIP and open `ocb.exe`. The app is not code-signed yet, so SmartScreen may stop it the first time: choose **More info**, then **Run anyway**. If Windows says `VCRUNTIME140.dll` is missing, install the [Visual C++ runtime](https://aka.ms/vs/17/release/vc_redist.x64.exe).

**macOS:** use Terminal. If you download with a browser, macOS blocks the app because it is not notarized by Apple yet.

```sh
curl -L https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-macOS-arm64.tar.gz | tar xz
./OpenClipboard/ocb
```

**Linux:** extract the archive and run `./OpenClipboard/ocb`. Automatic sync needs `xclip` on X11 or `wl-clipboard` on Wayland.

Keep the `web` folder next to the program.

## Use it

1. **Open the app on one computer.** The dashboard opens in your browser.
2. **Choose Pair a device.** Scan the QR code with your phone, or open the link on another computer.
3. **Paste, type or drop something in, then choose Send.** It appears on every paired device. Choose **Copy** there and paste it anywhere.

### Sync two desktops automatically

Run OpenClipboard on both. On the second, choose **Join another clipboard** and paste the invitation link from the first. Then turn on **Auto-send text** and **Auto-copy incoming text** on both. Sync keeps running after you close the browser tab.

### Pause, leave and stop

- **Pause** blocks new transfers and guest access. The history stays.
- **×** next to a device disconnects it. **Leave clipboard** on a linked desktop brings back its own history.
- **Power → Stop OpenClipboard**, or `Ctrl+C` in the console, ends the session and erases the history. Closing the browser tab does not.

## Good to know

- An invitation works once, for five minutes, while the pairing window is open. Everyone who joins sees the whole history, including pins.
- The console also prints a private dashboard link. It gives full control, so never share it.
- Limits per session: 16 devices, 64 items and 64 MiB in total. The oldest unpinned items drop off first. Pins count toward the limits.
- Automatic sync covers plain text up to 1 MiB. Send images and files from the dashboard.
- Phones cannot sync in the background. Browsers on a phone may ask you to long-press to paste text or save an image.
- If two tabs show the dashboard and one joins or leaves a clipboard, reload the other.

## Privacy and security

**What leaves your computer:** only what you send or choose to sync, and only to devices you paired. The app contacts no other server.

**What is protected:** requests and replies are encrypted with AES-GCM, using a random key for each device.

**What is not:**

- The dashboard loads over HTTP. Someone who can tamper with traffic on your network could change the page and capture keys or content.
- The cryptography comes from [Blood](https://github.com/anomalyco/blood) 0.0.23, which is pre-alpha and unaudited.
- The host computer can read everything that is shared.

So use a trusted home or office network or a private VPN, and never expose the port to the internet.

**Automatic sync can pick up passwords and one-time codes.** Choose **Pause** before copying anything sensitive. Windows and macOS let apps mark a copy as private, and OpenClipboard skips those, but not every app does it. It also refuses to share its own invitation and dashboard links. It does not look for secrets in files or images.

**Stopping erases the history, not the copies.** Downloads, clipboard managers and anything already pasted stay where they are.

Found a vulnerability? [Report it privately](https://github.com/shivajreddy/openclipboard/security/advisories/new).

## Command line

```text
ocb                    start and open the dashboard
ocb --no-open          print the private link without opening a browser
ocb --port=47382       use another port (1024–65535, default 47381)
ocb --local            accept connections only from this computer
ocb --help
```

## If pairing fails

- Both devices must be on the same network. Guest Wi-Fi often keeps devices apart.
- If the pairing window lists several addresses, try another one.
- If your firewall asks, allow OpenClipboard on private networks.

Still stuck? [Ask in Discussions](https://github.com/shivajreddy/openclipboard/discussions).

## Contributing

Bug reports, ideas and pull requests are welcome. The [contributor guide](.github/CONTRIBUTING.md) covers building from source, tests and how the code is laid out.

If OpenClipboard is useful to you, a star helps other people find it.

## License

[MIT](LICENSE). Bundled libraries are listed in [NOTICE.txt](NOTICE.txt).
