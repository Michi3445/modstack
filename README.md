<p align="center">
  <img src="assets/modstack-cover.png" alt="Modstack – Modpacks für Minecraft" width="720">
</p>

<p align="center">
  <b>A lightweight Minecraft mod manager for Windows.</b><br>
  Modrinth search, CurseForge import, world backups, crash analysis, friends and shared modpacks – in one app.
</p>

<p align="center">
  <a href="https://github.com/Michi3445/modstack/releases/latest/download/Modstack-Setup.exe"><img src="https://img.shields.io/badge/Download-Setup%20for%20Windows-3fdc8c?style=for-the-badge&logo=windows&logoColor=white" alt="Download Setup"></a>
  <a href="https://github.com/Michi3445/modstack/releases/latest/download/Modstack-win.zip"><img src="https://img.shields.io/badge/Portable-ZIP-28bee6?style=for-the-badge" alt="Portable ZIP"></a>
</p>

<p align="center">
  <a href="https://github.com/Michi3445/modstack/releases/latest"><img src="https://img.shields.io/github/v/release/Michi3445/modstack?label=version&color=3fdc8c" alt="Latest version"></a>
  <a href="https://github.com/Michi3445/modstack/releases"><img src="https://img.shields.io/github/downloads/Michi3445/modstack/total?color=28bee6" alt="Downloads"></a>
  <img src="https://img.shields.io/badge/platform-Windows%20x64-555" alt="Windows x64">
  <img src="https://img.shields.io/badge/language-Deutsch-555" alt="Deutsch">
</p>

---

<p align="center">
  <img src="docs/screenshots/home.png" alt="Start page with friends" width="820">
</p>

## Features

<table>
<tr>
<td width="50%" valign="top">

### Mods & modpacks
- Instances for **Fabric, Forge, NeoForge and Quilt**
- Search **mods, resource packs, shaders and modpacks** from Modrinth, with categories, sorting and typo-tolerant suggestions
- Required dependencies are installed automatically, conflicts are checked **before** installing
- Import **CurseForge** profiles (share code or `.zip`) and `.mrpack` files
- Drag & drop your own `.jar`, `.zip` or `.mrpack` files anywhere into the window
- One-click updates, enable/disable mods, mod detail pages
- Create a ready-to-run **server folder** from any instance

</td>
<td width="50%" valign="top">

### Safety
- **World backups** – manual, daily and before every update
- **Mod history** to roll back an update
- **Crash analysis** that explains missing dependencies, incompatible mods, memory and driver problems

### Friends
- Chats and group chats (up to 12 people)
- Share modpacks in the chat, keep **shared packs** in sync
- Friends appear as **3D skins** on the start page – click one to **join the pack they are playing**
- Send screenshots, Discord status

</td>
</tr>
<tr>
<td valign="top">

### Playing
- Starts through the **official Minecraft Launcher**
- Tracks **playtime** per instance, quietly in the notification area while you play
- Per-instance RAM, Java arguments, keybinds and Minecraft defaults

</td>
<td valign="top">

### App
- Signed **automatic updates**
- Themes, colors, fonts and sizes under **Oberfläche & Design** with live preview
- Offline installer with a choice of install folder

</td>
</tr>
</table>

## Screenshots

<table>
<tr>
<td><img src="docs/screenshots/search.png" alt="Mod search with categories and typo suggestions"></td>
<td><img src="docs/screenshots/settings.png" alt="Oberfläche & Design settings with live preview"></td>
</tr>
<tr>
<td align="center"><sub>Search with categories and typo suggestions</sub></td>
<td align="center"><sub>Oberfläche & Design with live preview</sub></td>
</tr>
</table>

<p align="center">
  <img src="docs/screenshots/setup.png" alt="Modstack Setup" width="420"><br>
  <sub>Offline installer</sub>
</p>

## Installation

1. Download **[Modstack-Setup.exe](https://github.com/Michi3445/modstack/releases/latest/download/Modstack-Setup.exe)** and run it.
2. Choose a folder (default: `%LOCALAPPDATA%\Programs\Modstack`) and click **Installieren**.
3. Modstack updates itself from now on.

Prefer no installer? Extract the [portable ZIP](https://github.com/Michi3445/modstack/releases/latest/download/Modstack-win.zip) and open `Modstack.exe`.

> [!NOTE]
> The setup is not code-signed yet. If Windows shows *"Windows protected your PC"*, click **More info → Run anyway**.

---

<details>
<summary><b>For developers</b> – build, tests, code layout, releases</summary>

### Build

```
npm install
npx @electron/packager . Modstack --platform=win32 --arch=x64 --asar --icon=assets/modstack.ico --ignore='\.log$' --ignore='^[\\/](test|docs)([\\/]|$)'
```

### Tests

```
npm test
```

The tests check the search helpers, screenshot validation, Minecraft option defaults,
that every file `index.html` loads exists and parses, and that the patch notes match the version.

### Code layout

- `main.js` and the other root `*.js` files run in the Electron main process.
- `index.html` is only the page skeleton. Styles live in `ui/app.css`.
- `ui/*.js` holds the main interface, split by area (core, instances, search, share-icons,
  instance-settings, home, settings, actions). They are classic scripts that share globals and
  load in that order after the feature scripts such as `friends-ui.js` and `library-ui.js`.
- `installer/` contains the offline Windows setup (`build.ps1`, `Setup.cs`, `InstallPackage.cs`).

### Releases

For a release, bump the app version and update `patch-notes.json` with the same
version and its changes. Package the Windows build and ZIP the
`Modstack-win32-x64` directory including its directory name. Run
`node scripts/prepare-update.js <Modstack-win32-x64> <Modstack-win.zip> <output-dir>`
and upload the generated files to the matching GitHub tag, for example `v1.11.0`.
Use `--full-only` when Windows files outside `resources/app.asar` have changed
without a change to the Electron version. Use a fresh output directory for each release.

Build the setup after the ZIP with
`./installer/build.ps1 -Zip <Modstack-win.zip> -Output <Modstack-Setup.exe>` and attach it to the
same release. Silent install: `Modstack-Setup.exe /S [/D=<folder>] [/NOSHORTCUT]`.

The signing script uses the private Ed25519 key at
`%LOCALAPPDATA%\ModstackRelease\update-signing-key.pem` or the file specified in
`MODSTACK_SIGNING_KEY`. Back up the private key securely and keep it out of Git and release assets.

### App updates

The Windows x64 app checks for signed GitHub releases at startup and under
**Optionen → Updates**. Firebase can announce a version at `modstackUpdates/windows-x64`
as a string such as `"1.11.0"`. Only an administrator can change the announcement.
If the announcement is missing or inaccessible, Modstack checks the latest GitHub release.
Windows runtime updates keep the previous program folder beside the updated app.
If the app is idle and no Minecraft instance is running, Modstack can install and restart
right away. Updates downloaded during use are installed when Modstack exits.

### Friends (Firebase)

Modstack uses Firebase Authentication with Email/Password and Firebase Realtime Database.
Publish `firebase-friends.rules.json` in the Realtime Database rules editor for a new database.
If a database already has rules, merge the `modstackFriends` branch into them and keep access
restricted at the database root so the branch rules can enforce membership.
The desktop app ships with the public Firebase Web App configuration in `friends-project.json`.
Use **Freunde → Firebase ändern** while signed out to connect a different project.
Publish the current rules file before enabling chat, shared packs or screenshots in a Firebase project.

</details>

<p align="center"><sub>Personal, non-commercial project. Mods come from <a href="https://modrinth.com">Modrinth</a>. Minecraft is a trademark of Mojang/Microsoft; Modstack is not affiliated with them.</sub></p>
