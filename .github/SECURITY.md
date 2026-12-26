# Security

Please [report vulnerabilities privately](https://github.com/shivajreddy/openclipboard/security/advisories/new) instead of opening an issue. Include the version, your system and the steps to reproduce it. Fixes go into the latest release.

These limits are already known and described in the [README](../README.md#privacy-and-security):

- The dashboard loads over HTTP, so an attacker who can change traffic on the network can capture keys or content.
- The cryptography comes from Blood 0.0.23, which is pre-alpha and unaudited.
- The host can read everything that is shared.

Ideas for removing them are welcome in public issues.
