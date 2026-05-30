# Memoria Reminders

[English](README.md) | **中文**

Memoria Reminders 是一个 Obsidian 插件,在保留 Memoria 笔记体验的同时,通过本地 macOS 伴侣程序加入可选的双向 Apple 提醒事项同步(Obsidian ⇄ macOS 提醒事项 ⇄ iCloud/iOS)。你的笔记始终以纯 Markdown 形式存放在仓库里;提醒事项同步完全可选,且只在你的 Mac 本地运行。

## 功能

- 兼容 Memoria 的 `YYYY.md` 笔记存储(每年一个 Markdown 文件,方便 grep,卸载插件后仍可读)。
- 重建的 Memoria 面板界面,用于浏览和撰写笔记。
- 针对带 `memoria-reminder:id` 标记的复选框行的可选 Apple 提醒事项同步。
- 反向导入:在 Apple「Memoria」列表里新建的提醒会回流进你的笔记。
- 墓碑(tombstone)机制,避免已删除的条目在下次同步时复活。

## 安装插件

### 手动安装

1. 从最新 Release 下载 `main.js`、`manifest.json`、`styles.css`。
2. 把这三个文件复制到你的仓库目录 `<Vault>/.obsidian/plugins/memoria-reminders/`。
3. 在 Obsidian 中打开 设置 → 第三方插件,启用 **Memoria Reminders**。

### BRAT(可选)

如果你用 [BRAT](https://github.com/TfTHacker/obsidian42-brat) 插件,把本仓库添加为 beta 插件,BRAT 会自动安装并保持更新。

## macOS 伴侣程序配置

提醒事项同步需要本地伴侣程序(仅 macOS)。没有它,插件仍可作为独立的笔记工具使用。

1. 从最新 Release 下载伴侣程序压缩包(`Memoria-Reminders-companion-macos.zip`)并解压。
2. 启动 **Memoria Reminders.app**。
3. 当 macOS 弹出提示时,授予该应用**完全访问提醒事项**的权限。
4. 复制应用显示的**配对令牌(pairing token)**。
5. 在 Obsidian 插件设置里,把伴侣程序 URL 设为 `http://127.0.0.1:8765`,并粘贴配对令牌。
6. 开启同步。

同步范围**仅限**名为 **「Memoria」** 的那一个 Apple 提醒事项列表——其他列表不会被读取或写入。

### Gatekeeper 提示(未签名应用)

伴侣程序**未签名、未公证**。首次启动时 macOS 会拦截它。打开方式:

- 右键(或按住 Control 点击)**Memoria Reminders.app** → **打开**,在弹窗里确认;**或**
- 打开 **系统设置 → 隐私与安全性**,找到被拦截应用的提示,点击 **仍要打开**。

如果 macOS 仍然拒绝打开(在较新系统上对未签名应用很常见),在终端里去掉隔离属性,然后正常打开:

```sh
xattr -dr com.apple.quarantine "Memoria Reminders.app"
```

在解压出应用的那个文件夹里运行该命令(或把 `"Memoria Reminders.app"` 换成它的完整路径)。

这一步只需做一次。

## Credits / 鸣谢

本项目基于 **zololiu** 的 **Memoria**(原作者)构建,采用 MIT 许可证:
<https://github.com/i-iooi-i/obsidian-memoria>

插件界面与样式改编自 Memoria,并保留其许可证与版权声明。本项目为独立项目,**与原作者无隶属关系,亦未获其背书**。

## 许可证

- 本交付物(伴侣程序 + 重建部分)采用 **MIT 许可证**,Copyright (c) 2026 Ethan —— 见 [`LICENSE`](LICENSE)。
- 随附的原始 Memoria 采用 **MIT 许可证**,Copyright (c) 2026 zololiu —— 见 [`NOTICE`](NOTICE) 与 [`licenses/memoria-LICENSE`](licenses/memoria-LICENSE)。
