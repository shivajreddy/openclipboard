# Connect a computer

`ocb connect` runs in the background and keeps a computer's clipboard in step with your server. Text you copy goes to your other devices, and text copied elsewhere is ready to paste. Images and files go through the web page.

Replace `clip.example.com` with the address of [your server](server.md).

## Windows

In PowerShell:

```powershell
$app = "$env:LOCALAPPDATA\Programs\OpenClipboard"
curl.exe -Lo "$env:TEMP\ocb.zip" https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-Windows-x64.zip
Expand-Archive "$env:TEMP\ocb.zip" $app -Force
& "$app\ocb.exe" connect https://clip.example.com
```

Your browser opens. Check that it shows the same code as PowerShell, then choose **Connect**.

Once it works, press `Ctrl+C` and make it start with Windows, without a window:

```powershell
$run = "--headless `"$env:LOCALAPPDATA\Programs\OpenClipboard\ocb.exe`" connect --no-open"
Set-ItemProperty HKCU:\Software\Microsoft\Windows\CurrentVersion\Run OpenClipboard "conhost.exe $run"
Start-Process conhost.exe $run
```

If Windows says that `VCRUNTIME140.dll` is missing, install the [Visual C++ runtime](https://aka.ms/vs/17/release/vc_redist.x64.exe).

## macOS

You need macOS 15 or newer on Apple silicon. In Terminal:

```sh
curl -L https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-macOS-arm64.tar.gz |
  tar xz -C ~
~/OpenClipboard/ocb connect https://clip.example.com
```

Your browser opens. Check that it shows the same code as Terminal, then choose **Connect**. If macOS asks whether `ocb` may paste from other apps, allow it.

Once it works, press `Ctrl+C` and make it start when you log in:

```sh
mkdir -p ~/Library/LaunchAgents
cat > ~/Library/LaunchAgents/openclipboard.plist <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>openclipboard</string>
  <key>ProgramArguments</key>
  <array><string>$HOME/OpenClipboard/ocb</string><string>connect</string><string>--no-open</string></array>
  <key>RunAtLoad</key><true/>
</dict>
</plist>
EOF
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/openclipboard.plist
```

## Linux

Install `curl`, and `wl-clipboard` on Wayland or `xclip` on X11. On an ARM computer, use `arm64` instead of `x64`.

```sh
curl -L https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-Linux-x64.tar.gz |
  tar xz -C ~
~/OpenClipboard/ocb connect https://clip.example.com
```

Your browser opens. Check that it shows the same code as the terminal, then choose **Connect**.

Once it works, press `Ctrl+C` and make it start when you log in:

```sh
mkdir -p ~/.config/autostart
cat > ~/.config/autostart/openclipboard.desktop <<'EOF'
[Desktop Entry]
Type=Application
Name=OpenClipboard
Exec=sh -c "exec ~/OpenClipboard/ocb connect --no-open"
EOF
```

If your desktop has no autostart folder, as with Sway and Hyprland, run `~/OpenClipboard/ocb connect --no-open` from its configuration.

## Good to know

- **Update:** stop OpenClipboard, run the download command again, and start it.
- **Stop:** run `Stop-Process -Name ocb` on Windows or `pkill -f "ocb connect"` on macOS and Linux.
- **Disconnect for good:** open the web page, choose the pencil next to the computer, then **Sign out**.
- Copies you made before connecting are never sent. Copies made while the server is unreachable are sent when it is back, newest only.
- Password managers can mark a copy as private. On Windows and macOS, OpenClipboard skips those. On Linux, use **Pause** on the web page first.
- Text over 1 MiB stays on the computer where you copied it.
