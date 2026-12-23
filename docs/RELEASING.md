# Releasing Hudini

## CHANGELOG.md format

The file is built into Hudini Host (`GET /api/changelog`, the "What's new" window and list), and the release workflow
copies the section of the tag version into the release notes, which an older Host shows before it installs the update.
Every released version needs its section **before the build**:

```
## 1.2.0-rc.1

<!-- date: 2026-11-29 -->

**EN**
- One change per line. A long line may go on in the next one if that one is indented.

**RU**
- ...

**UK**
- ...

**DE**
- ...

### Testing

**EN**
- What beta testers should check.

**RU**
- ...
```

- The heading is exactly `## <version>`, the same string as `VERSION` in `server/server.js`.
- The date is a comment, so it does not show on GitHub.
- Language blocks start with `**EN**`, `**RU**`, `**UK**`, `**DE**` on a line of their own. A missing language falls
  back to English. Optional `#### Title` lines split a block into titled parts.
- `### Testing` (exactly this heading) opens the list of what is being tested, with its own language blocks. It is
  shown for beta (`-rc.N`) versions only. Everything after it in the section belongs to the testing list.
- Any other plain text ends a language block and is not shown in the program. Only plain text is shown: bold, code and
  link markup is removed.
- Limits per language: 20 parts, 60 lines each, 1000 characters a line; the program shows the newest 40 versions.

## Signing the site (1.2 and later)

GitHub Pages publishes `web/` right after a push to `main`, but Hudini Host 1.2+ loads the new widget files into OBS only
after they are signed. Host 1.1 and older take them unsigned, as before.

1. One-time setup, before the workflow reaches `main` and before the first 1.2 release. The site has its own key, not the
   one that signs app updates.
   - Settings → Environments → New environment `site-sign`. Required reviewers: the owner. Deployment branches and tags:
     selected branches, only `main`. Do this first: GitHub creates a missing environment by itself, without any protection.
   - `node tools/signing-key.mjs site` writes the private key to `~/hudini-site-signing.key` without printing it. Add that
     file as the secret `HUDINI_SITE_SIGNING_KEY` of the environment `site-sign` (not as a repository secret, which any
     workflow could read), keep a copy in a password manager, delete the file.
   - Put `~/hudini-site-signing.pub` into `const SITE_KEY` in `server/server.js`. While it is empty, Hudini Host takes
     nothing from the site, the signing job fails, and the release workflow refuses to publish.
2. After a push to `main` that changes the site, "Pages" deploys it and "Sign the site" starts and waits. Check the commit
   and approve the `site-sign` environment: this is the "sign the site" button. Approve soon after the deploy: until then
   a Host without saved files serves the built-in ones, and the others keep the previous signed ones.
3. The job puts `site-manifest.json` and `site-manifest.json.sig` into the pre-release `site-manifest` (created on the first
   run; never delete it or mark it latest). Hosts pick it up within 10 minutes. A widget that reloaded itself for a new
   version before the signature asks the Host again every 10 minutes and reloads once the new widget is there (widgets
   from 1.1 and older need the OBS source refreshed).
4. Manual run: Actions → "Sign the site" → Run workflow on `main` (for example if an upload failed).

The workflow has two jobs. "build" runs the repository's scripts without the key. "sign" holds the key and runs only the
code written in `site-sign.yml`: it accepts the manifest only if `seq` is the commit time and every SHA-256 equals the
file under `web/` in that commit. So `tools/build-site.sh` must copy `web/widget` and `web/shared` unchanged, or nothing
gets signed. Before approving, look for changes to `.github/workflows/`: they are what handles the key.

Rules:
- To roll the site back, revert with a new commit and sign it. Hosts refuse a signature of an older commit.
- Raise `WIDGET_VER` with every widget change: a Host ignores a signed widget older than its built-in one, but with an
  equal number the signed site files win over the built-in ones. So after a release that changes widget files, sign the
  site from a commit that has them.
- Released Hosts know one site key. A new key reaches them only with an app update, so keep the copy of the private key.
- A new file in the `EMBED` table of `server/server.js` is added to the manifest automatically; never remove one while
  released Hosts still expect it.

## 1.1.2 (patch, branch `v1`)

Same steps as 1.1.1; version `1.1.2`, `## 1.1.2` in `CHANGELOG.md`. Before every release open the Host window and the panel on en, uk and de and check that no Russian is left (`tests/i18ncov.test.js` covers the HTML and the Host scripts, not the panel scripts).

## 1.1.1 (patch, branch `v1`)

Same steps and archive names as 1.1.0 (`HudiniHost-<system>-1.1.1.zip`). Version `1.1.1` is in `server/server.js`, `server/package.json`, `app/src-tauri/Cargo.toml`, `app/relay/Cargo.toml` and `tauri.conf.json`; add a `## 1.1.1` section to `CHANGELOG.md`.

## 1.1.0 (branch `v1`)

Version `1.1.0` is in `server/server.js`, `server/package.json`, `app/src-tauri/Cargo.toml` and `tauri.conf.json`.
The release has exactly three archives, plus the checksums:
- `HudiniHost-windows-1.1.zip`, `HudiniHost-linux-1.1.zip` and one universal `HudiniHost-mac-1.1.zip` (Apple Silicon and Intel).
  Windows and Linux: a `HudiniHost/` folder with the app (`HudiniHost[.exe]`), `hudini-server[.exe]` next to it, `data/` and README.txt.
  macOS: the same folder holds `Hudini.app` (the `hudini-server` sidecar is inside the bundle, in `Contents/MacOS/`, not next to it), `data/` and README.txt.
- A manual run publishes only with all three systems selected; a partial set is refused for a real release, use `dry_run` for partial builds.
- `SHA256SUMS.txt` and `SHA256SUMS.txt.sig` cover these three zips (same signing key as before).
- The single-file legacy zips (`HudiniHost-windows.exe.zip`, ...) and the `legacy` job are gone, so rc.3 and older installs no longer update themselves.
- Windows and Linux keep the `HudiniHost-` names, so 1.0 installs still update themselves. 1.1 picks `HudiniHost-mac-<ver>.zip`
  (or `Hudini-mac-<ver>.zip`) on both Mac architectures.
  **1.0.0 on a Mac cannot self-update** (it looks for `mac-arm64` / `mac-intel`): the user downloads 1.1 by hand once and keeps `data/`. The changelog says so.

How the macOS archive is built (one `build` matrix entry, `triple: universal-apple-darwin`): the Bun server is compiled for `bun-darwin-arm64`
and `bun-darwin-x64` and combined with `lipo` into `binaries/hudini-server-universal-apple-darwin`. Tauri's universal build also needs the two
per-arch sidecars (`-aarch64-apple-darwin`, `-x86_64-apple-darwin`), which the workflow leaves in place. Both Rust targets are installed;
the app comes from `target/universal-apple-darwin/release/bundle/macos/Hudini.app`.

Release notes: add a `## 1.1.0` section to `CHANGELOG.md` (EN, RU, UK, DE lines; the heading is exactly the version). The publish job takes the
section for the tag version, puts it under "What's new" in the release body after the download instructions, and fails if the section is missing.

1. All suites green: `cd tests && node run.js`.
2. Dry run: Actions -> "Hudini Host release" -> Run workflow on `v1` with "dry_run" checked. Download the mac zip and check it is universal
   (`lipo -archs` on the binaries in `Hudini.app/Contents/MacOS/` shows `x86_64 arm64`), and that the Windows/Linux layouts are unchanged.
3. Merge `v1` into `main` (fast-forward) and raise `"panel"` in `web/site/version.json` as needed.
4. Push the tag `v1.1.0` (strictly `vX.Y.Z`), approve the `release` environment, check the release body and the three zips.
5. Live test: 1.0.0 -> 1.1.0 self-update on Windows and Linux; fresh Mac install on Apple Silicon and Intel.

## 1.0.0 (branch `v1`)

One app, Hudini (Tauri 2, `app/`), for both roles; the Bun server runs next to it as the `hudini-server` sidecar.
The version is already `1.0.0` in `server/server.js`, `server/package.json`, `app/src-tauri/Cargo.toml` and
`tauri.conf.json`; download links point to `releases/latest`.

1. All suites green: `cd tests && node run.js`; Rust: `cargo test --manifest-path app/relay/Cargo.toml` and the same for `app/appsound/Cargo.toml`.
2. Optional dry run: Actions → "Hudini Host release" → Run workflow on `v1` with "dry_run" checked.
   Download one zip and check its layout (see step 4).
3. Merge `v1` into `main` (fast-forward). GitHub Pages publishes the new site in 1–2 minutes.
4. Push the tag: `git tag v1.0.0 && git push origin v1.0.0` (strictly `vX.Y.Z`). The workflow publishes the release
   as latest. **The file names stay as in rc.4**, because rc.4 installs look for them when they update themselves:
   - `HudiniHost-windows-1.0.zip`, `HudiniHost-linux-1.0.zip`, `HudiniHost-mac-arm64-1.0.zip`, `HudiniHost-mac-intel-1.0.zip`:
     a `HudiniHost/` folder with the app (`HudiniHost[.exe]`; macOS: `Hudini.app`), `hudini-server`, `data/` and README.txt.
   - `HudiniHost-windows.exe.zip` and the other single-file names, `SHA256SUMS.txt` and `SHA256SUMS.txt.sig`
     (signed with the same key as rc.4).
   Renaming the zips to `Hudini-<os>-<version>.zip` can happen from 1.0.1 on: the 1.0 updater accepts both names.
5. Live test with [rc-checklist.md](rc-checklist.md), including the rc.4 → 1.0.0 self-update on Windows.
   On macOS rc.4 cannot update itself (it expects `Hudini Host.app`): Mac users install 1.0 by hand, keeping `data/`.

## 1.0.0-rc.4 (released)

Hudini Host becomes a desktop app (Tauri 2, `app/`): a window plus a tray icon, optional autostart,
and the Bun server (`server/server.js`) runs next to it as the `hudini-server` sidecar.

0. Update signing (once): `node tools/signing-key.mjs` writes the private key to `~/hudini-signing.key` without printing it.
   Paste that file into the repository secret `HUDINI_SIGNING_KEY` (Settings → Secrets and variables → Actions),
   keep a copy in a password manager, delete the file. Put `~/hudini-signing.pub` into `const UPDATE_KEY` in `server/server.js`.
   The publish job signs `SHA256SUMS.txt` (`SHA256SUMS.txt.sig`); rc.4 and later refuse an update without a valid signature.
1. Optional dry run: Actions → "Hudini Host release" → Run workflow on `rc4` with "dry_run" checked.
   It builds all four systems and keeps the zips as workflow artifacts; nothing is published.
2. Merge `rc4` into `main` (fast-forward). GitHub Pages publishes the new site in 1–2 minutes.
3. Push the tag: `git tag v1.0.0-rc.4 && git push origin v1.0.0-rc.4`. The "Hudini Host release" workflow
   builds the Tauri app on Windows, Linux (Ubuntu 22.04) and macOS (Apple Silicon and Intel) and publishes
   the pre-release "Hudini 1.0 RC4" with:
   - `HudiniHost-windows-1.0rc4.zip`, `HudiniHost-linux-1.0rc4.zip`, `HudiniHost-mac-arm64-1.0rc4.zip`,
     `HudiniHost-mac-intel-1.0rc4.zip`: a "Hudini Host" folder with the app, `hudini-server`, `data/` and README.txt
     (macOS: `Hudini Host.app` with the server inside the bundle). These are the downloads.
   - `HudiniHost-windows.exe.zip`, `HudiniHost-linux.zip`, `HudiniHost-mac-arm64.zip`, `HudiniHost-mac-intel.zip`:
     single-file server builds with the old names, only so rc.3 installs update themselves.
   - `SHA256SUMS.txt` for all zips.

   File names use the short version: 1.0.0-rc.4 → `1.0rc4`, 1.0.0 → `1.0`, 1.0.2 → `1.0.2`.
4. Once: Actions → "Rename old Overlay Host releases" → Run workflow with "apply" unchecked, check the list,
   then run it again with "apply" checked. The `host-v…` releases become pre-releases titled
   "Overlay Host beta 0.1.0 (host-v1.0.0)" … "Overlay Host beta 0.5.0 (host-v1.4.0)"; tags and files stay.
   Until 1.0.0 no release is marked latest.
5. Live test with [rc-checklist.md](rc-checklist.md), including the tray, autostart and the rc.3 → rc.4 self-update.

## 1.0.0-rc.3 (released)

1. Merge `hud` into `main` (fast-forward). GitHub Pages publishes the new site in 1–2 minutes.
2. Push the tag: `git tag v1.0.0-rc.3 && git push origin v1.0.0-rc.3`. The "Hudini Host release" workflow builds
   Windows, Linux and macOS binaries and publishes a pre-release. rc.2 builds update themselves to rc.3.
3. Live test with [rc-checklist.md](rc-checklist.md), plus the case, the giveaway on a real Twitch chat,
   custom fonts and the HUD styles on live CS2.

## 1.0.0-rc.2 (released)

1. Merge `v1` into `main`. GitHub Pages publishes the new site in 1–2 minutes.
   From that moment Overlay Host 1.4 stops showing uploaded files: the streamer installs rc.1.
2. Push the tag: `git tag v1.0.0-rc.2 && git push origin v1.0.0-rc.2`. The "Hudini Host release" workflow builds
   Windows, Linux and macOS binaries and publishes a pre-release.
3. Live test with [rc-checklist.md](rc-checklist.md).
