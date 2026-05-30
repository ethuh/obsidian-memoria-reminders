# Memoria Reminders

**English** | [中文](README.zh-CN.md)

Memoria Reminders is an Obsidian plugin that keeps the Memoria memo experience and adds opt-in two-way Apple Reminders sync through a local macOS companion app (Obsidian ⇄ macOS Reminders ⇄ iCloud/iOS). Your memos stay as plain Markdown in your vault; the Reminders bridge is entirely optional and runs locally on your Mac.

## Features

- Memoria-compatible `YYYY.md` memo storage (one Markdown file per year, grep-friendly, readable without the plugin).
- The reconstructed Memoria panel UI for browsing and writing memos.
- Opt-in Apple Reminders sync for checkbox rows tagged `memoria-reminder:id`.
- Inbound import of reminders created in the Apple "Memoria" list back into your memos.
- Tombstones to prevent deleted items from resurrecting on the next sync.

## Install the plugin

### Manual install

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest Release.
2. Copy the three files into your vault at `<Vault>/.obsidian/plugins/memoria-reminders/`.
3. In Obsidian, open Settings → Community Plugins, and enable **Memoria Reminders**.

### BRAT (alternative)

If you use the [BRAT](https://github.com/TfTHacker/obsidian42-brat) plugin, add this repository as a beta plugin and BRAT will install and keep it updated automatically.

## macOS companion setup

Reminders sync requires the local companion app (macOS only). Without it, the plugin still works as a standalone memo tool.

1. Download the companion zip (`Memoria-Reminders-companion-macos.zip`) from the latest Release and unzip it.
2. Launch **Memoria Reminders.app**.
3. Grant the app **full access to Reminders** when macOS prompts.
4. Copy the **pairing token** shown by the app.
5. In the Obsidian plugin settings, set the companion URL to `http://127.0.0.1:8765` and paste the pairing token.
6. Enable sync.

The sync surface is the single Apple Reminders list named **"Memoria"** only — no other lists are read or written.

### Gatekeeper note (unsigned app)

The companion app is **not signed or notarized**. On first launch, macOS will block it. To open it:

- Right-click (or Control-click) **Memoria Reminders.app** → **Open**, then confirm in the dialog, **or**
- Open **System Settings → Privacy & Security**, scroll to the blocked-app message, and click **Open Anyway**.

If macOS still refuses to open it (common on recent versions for unsigned apps), remove the quarantine flag from Terminal, then open it normally:

```sh
xattr -dr com.apple.quarantine "Memoria Reminders.app"
```

Run that command from the folder where you unzipped the app (or replace `"Memoria Reminders.app"` with its full path).

You only need to do this once.

## Credits / 鸣谢

Built on **Memoria** by **zololiu** (original author), licensed under the MIT License:
<https://github.com/i-iooi-i/obsidian-memoria>

The plugin UI and CSS are adapted from Memoria. This is an independent project and is **not affiliated with or endorsed by** the original author.

本项目基于 zololiu 的 **Memoria**（MIT 许可）构建，界面与样式改编自原 Memoria，并保留其许可证与版权声明。本项目为独立项目，与原作者无隶属关系，亦未获其背书。

## License

- This deliverable (companion app + reconstruction work) is licensed under the **MIT License**, Copyright (c) 2026 Ethan — see [`LICENSE`](LICENSE).
- The bundled original Memoria is licensed under the **MIT License**, Copyright (c) 2026 zololiu — see [`NOTICE`](NOTICE) and [`licenses/memoria-LICENSE`](licenses/memoria-LICENSE).
