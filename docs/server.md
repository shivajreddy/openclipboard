# Set up the server

One small program holds the clipboard, and all your devices connect to it. You need:

- **A computer that stays on**, with `curl` installed. These steps use Linux. The server also runs on Windows and macOS.
- **An HTTPS address** for it, such as `https://clip.example.com`, through a reverse proxy like Caddy or nginx.
- **A sign-in provider** that supports OpenID Connect, such as [Pocket ID](https://pocket-id.org), Authentik, Authelia or Keycloak.

Replace `clip.example.com` and `id.example.com` below with your own addresses.

## 1. Add OpenClipboard to your sign-in provider

In Pocket ID:

1. Open **Administration → Clients** and choose **Add client**.
2. Enter the name `OpenClipboard`, choose the client type **Public**, and enter the callback URL `https://clip.example.com/callback`. Choose **Create client**.
3. Copy the **Client ID**.
4. Open the **Access** tab and choose who can sign in.

> [!IMPORTANT]
> Everyone you allow here shares one clipboard and can read all of its history. For a clipboard of your own, allow a group that only you are in.

With another provider, create a public client that uses PKCE, with the same callback URL and the `openid` scope.

## 2. Start the server

Download OpenClipboard into `/opt`. On an ARM computer, such as a Raspberry Pi, use `arm64` instead of `x64`.

```sh
curl -L https://github.com/shivajreddy/openclipboard/releases/latest/download/OpenClipboard-Linux-x64.tar.gz |
  sudo tar xz -C /opt --no-same-owner
```

Save this as `/etc/systemd/system/openclipboard.service`, with your addresses and the client ID from step 1:

```ini
[Unit]
Description=OpenClipboard

[Service]
ExecStart=/opt/OpenClipboard/ocb serve \
    --url=https://clip.example.com \
    --issuer=https://id.example.com \
    --client-id=CLIENT_ID \
    --data=/var/lib/openclipboard
DynamicUser=yes
StateDirectory=openclipboard
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

Then start it now and after every reboot:

```sh
sudo systemctl enable --now openclipboard
```

## 3. Give it an HTTPS address

**Caddy** gets the certificate for you:

```
clip.example.com {
    reverse_proxy 127.0.0.1:47381
}
```

**nginx** needs a higher upload limit for files:

```nginx
server {
    listen 443 ssl;
    server_name clip.example.com;
    ssl_certificate     /path/to/fullchain.pem;
    ssl_certificate_key /path/to/privkey.pem;
    client_max_body_size 17m;

    location / {
        proxy_pass http://127.0.0.1:47381;
    }
}
```

With another proxy, allow 17 MB uploads and turn off response buffering.

If the proxy runs on another computer or in a container, add `--listen=0.0.0.0:47381` to the command and let your firewall admit only the proxy.

## 4. Sign in

Open `https://clip.example.com`, sign in, and choose **Add a device**. Then connect your [computers](computers.md) and your [iPhone](iphone.md).

## Update

Run the download command from step 2 again, then `sudo systemctl restart openclipboard`. Your devices stay signed in. The history starts empty, because it is never written to disk.

## Options

| Option | Meaning |
|---|---|
| `--url` | The HTTPS address people open. Required. |
| `--issuer` | The address of your sign-in provider. Required. |
| `--client-id` | OpenClipboard's client ID there. Required. |
| `--listen` | The IP address and port your proxy connects to. Default: `127.0.0.1:47381` |
| `--data` | The folder that remembers signed-in devices, in `devices.json`. Delete that file to sign everyone out. |
| `--ntfy` | The [ntfy](https://ntfy.sh) server that tells iPhones about new text. Default: `https://ntfy.sh` |

## If something is wrong

The server says why in its log: `journalctl -u openclipboard`.

- **The provider says the callback or redirect URL is not registered.** It must be exactly your address followed by `/callback`.
- **"Your sign-in provider did not answer as expected."** The server must be able to reach the provider, and `--issuer` must be the address the provider calls itself. Open `https://id.example.com/.well-known/openid-configuration` and look for `issuer`.
- **"Open OpenClipboard at the address your server was set up with."** Your browser's address and `--url` differ.
- **New items appear only after a reload.** Your proxy holds back live updates. Turn off response buffering.

Still stuck? [Ask in Discussions](https://github.com/shivajreddy/openclipboard/discussions).
