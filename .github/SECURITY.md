# Security

Please [report vulnerabilities privately](https://github.com/shivajreddy/openclipboard/security/advisories/new) instead of opening an issue. Include the version, your system and the steps to reproduce it. Fixes go into the latest release.

These are by design, and the [README](../README.md#privacy-and-security) explains them:

- The server can read everything that is shared.
- Everyone your sign-in provider lets in shares one clipboard, and can approve and sign out devices.
- HTTPS is the reverse proxy's job. The server itself listens on `127.0.0.1` unless you change `--listen`.

Ideas for improving on them are welcome in public issues.
