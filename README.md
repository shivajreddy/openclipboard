# <img src="web/openclipboard.png" width="40" alt=""> OpenClipboard

OpenClipboard shares text, images and files between devices on a trusted local network. One desktop hosts a session. Other devices join from a browser or run OpenClipboard for background text sync. There is no account, cloud service, or installed background service.

**Upgrading?** Save anything you need before stopping the old session. The pairing protocol changed. Update every desktop, including its `web/` folder, then reload the dashboard and pair devices with fresh invitations.

## Start and pair

1. On Windows, extract `OpenClipboard-Windows-x64.zip` and open **ocb.exe**. Keep `web/` next to the executable. The dashboard opens in your browser. The console shows a private link for reopening it. Never share that link.
2. Select **Pair a device**. On your phone, scan the QR code with the camera. On another computer, open the invitation link in a browser. Choose a device name and join. Each invitation works once for five minutes or until you close the pairing window. Everyone who joins can see the current history, including pins.
3. To sync in the background between desktops, start OpenClipboard on both. On the second desktop, select **Join another clipboard** and paste the *invitation* link from the first. Each computer has its own **Auto-send text** and **Auto-copy incoming text** switches. They start off. Enable both on both computers for two-way text sync.
4. Type or paste into the box, attach or drop files, then choose **Send** (`Ctrl`/`⌘` + `Enter`). Browsers with clipboard access also show a **Paste** button for text and screenshots. On the other device, choose **Copy** and paste into your app. Click an item for a larger preview or to save it. Press `/` to search names, senders, formats and previews.

**Pause** blocks new transfers and guest access. It leaves the host's history intact. **Leave clipboard** on a linked desktop restores its previous local history. The host can disconnect a device with the × beside its name. **Power → Stop OpenClipboard** or `Ctrl+C` in the console ends the process and discards the session. Closing the browser alone leaves OpenClipboard running, including any automatic sync you enabled. A browser guest may need a fresh invitation after closing its tab.

If a different dashboard tab joins or leaves a clipboard, reload the old tab before using it again. This keeps actions intended for one history from changing another.

## Formats and limits

- Text, links, code and hex colors use UTF-8. When the browser supplies HTML and plain text together, pasting into an empty composer preserves both. Editing switches to plain text. Rich copy depends on the browser and destination app.
- Paste screenshots, or attach images, RTF documents, archives, audio, video and other files. Files keep their original bytes. Common raster images can be previewed. Browsers with clipboard permission can copy them as a still PNG; on phones and HTTP pages, try long-pressing text or saving an image. Files transfer as downloads.
- Automatic desktop sync is for new plain text up to 1 MiB, including the text alternative of formatted items. Desktop apps sample clipboard changes; rapid successive copies can collapse to the latest value. When a linked desktop sees both a new local copy and an incoming update in one poll, the local copy wins. Mobile and browser-only clients require a user gesture. There are no native mobile apps.
- Maximum 16 devices including the host, 16 MiB per item, 64 items and 64 MiB of history payload per session. Older unpinned items roll off first. Pinned items survive **Clear history** and count toward the limits. Stop clears everything.
- Before sending, the dashboard checks that the draft and files fit alongside the pins it can see. It sends items one at a time. A network error can leave a batch partly sent, and another device can change the history during a send.

## Privacy and networking

**Experimental. Use a trusted private network and avoid secrets.** The host listens on IPv4 TCP port `47381` by default. The interface is served over HTTP. The app encrypts API requests and replies using AES-GCM with random per-device keys. Invitations carry secrets in URL fragments and are replaced with session credentials on join. The host can read the content. An attacker able to change the HTTP page could capture keys or data. Blood 0.0.23's cryptography is pre-alpha and unaudited. Do not expose this port to the public internet.

Automatic sharing may include passwords, one-time codes and private messages. Pause before copying sensitive material. OpenClipboard filters dashboard and invitation links in shared text, including pasted HTML. It does not scan files or images for secrets. Windows and macOS skip some private clipboard markers, but apps do not all set them. OpenClipboard keeps its history in RAM. Browsers use tab session storage for credentials. Downloads, clipboard managers, the system clipboard and copies already received can outlive a session.

If pairing fails, select the correct Wi-Fi or private VPN address in the pairing window. Both devices need to reach that address. Guest Wi-Fi can isolate clients. Allow OpenClipboard on trusted private networks if your firewall asks.

## Command line

The command is `ocb`. From the extracted or built folder, use `.\ocb.exe` in PowerShell or `./ocb` on macOS and Linux.

```text
ocb --help
ocb --no-open --port=47382
ocb --local
```

`--no-open` prints the private link without starting a browser. `--port` accepts ports 1024–65535. `--local` accepts connections only from this computer.

## Build from source

Run from the `openclipboard/` project root with Blood 0.0.23, Git and Clang. The first build fetches the pinned Blood packages. The dashboard libraries are already bundled; no Node runtime is required to use OpenClipboard.

**Windows x64:** install Visual Studio's Desktop development with C++ workload and Windows SDK. `blood.ps1` uses the project's `.tools/` compilers or those on PATH. Running the compiled app requires the Microsoft Visual C++ x64 runtime (`VCRUNTIME140.dll`).

```powershell
.\blood.ps1 check
.\blood.ps1 test
.\blood.ps1 build --release --opt s -o ocb.exe
.\ocb.exe
```

`.\package.ps1` builds `ocb.exe` with the Windows icon and creates `dist/OpenClipboard-Windows-x64.zip`.

**macOS / Linux:** macOS needs Xcode Command Line Tools. On Linux, install `wl-clipboard` for Wayland or `xclip` for X11 if you want automatic text sync, and `xdg-open` for browser launch.

```sh
blood check
blood test
blood build --release --opt s -o ocb
./ocb
```

For a loopback integration test after building, run `node smoke.mjs` (Node 22+). It starts two local processes on ports 47393 and 47395, simulates a browser client and shuts them down. Clipboard access stays disabled. To regenerate `web/vendor.js` after changing its two dependencies, run `npm ci` and `npm run bundle`.

The network, pairing, history and sync logic are Blood. `native/` contains the Win32 and AppKit clipboard adapters. Linux runs the clipboard utilities with argument arrays and pipes. The HTML/CSS/JavaScript dashboard is served directly by the Blood executable.

The original artwork is in `assets/openclipboard.png` and `assets/openclipboard_text.png`. The dashboard uses smaller copies in `web/openclipboard.png` and `web/wordmark.png`. Windows embeds `assets/openclipboard.ico`.
