# SoYes

[SoYes website](https://soyes.app/) · [Screenshots](https://soyes.app/#screenshots) · [All downloads](https://soyes.app/#downloads)

**A Windows controller for Sonos and the music on your network.** Pick a room, start a mix and bring in another speaker without leaving your library.

**[Download SoYes Setup for Windows x64](https://github.com/smartdevuk/SoYes/raw/refs/heads/main/downloads/SoYes-Setup-0.1.0-x64.exe)** · [Portable ZIP](https://github.com/smartdevuk/SoYes/raw/refs/heads/main/downloads/SoYes-0.1.0-windows-x64.zip) · [Checksums](downloads/SHA256SUMS) · [Setup and troubleshooting](GUIDE.md)

The 0.1.0 preview supports Windows 10 and 11 x64 with the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). Setup installs for your Windows account, adds a Start menu shortcut and offers an optional desktop shortcut. The installer and application are unsigned.

[![SoYes playing After Dark, with two rooms linked, six Quick Play mixes, recently played items and the queue](docs/home.png)](docs/home.png)

### First listen

1. Close SoYes if it’s already running, open **SoYes-Setup-0.1.0-x64.exe** and select **Install**. For the portable edition, extract the ZIP and open **SoYes.exe**. Both editions use the same settings and index.
2. Connect to the same private network as your Sonos system. Allow private network access if Windows prompts. You can also choose **This PC** for local listening.
3. In **Settings → Add music**, paste a folder that opens in File Explorer, for example `\\NAS\Music`. Choose **Save & scan**. Add audiobooks as a separate folder.
4. Pick a room, check the volume and click a **Quick Play** mix. Right-click it to preview the selection or save it as a playlist.

### All your music, including tracks missing from Sonos

SoYes builds its own index on the PC. It can search beyond the [65,000-song limit of the Sonos music library](https://support.sonos.com/en-gb/article/missing-tracks-or-albums-in-sonos-music-library). You can browse while a large library is indexing. Repeat scans reuse unchanged files.

By default, the PC serves selected files to your speakers while SoYes is open. If Sonos already has access to your network folder, enable **Let Sonos read network shares directly** to play from the share with the app closed. No Plex server or new account is required.

- **Quick Play** rotates artists across up to 24 tracks. Try Indie, UK indie, Rock, Pop, Classical and All songs. Summer and Christmas appear in season when matching music is available.
- **Recently played** brings songs, stations, mixes, playlists, episodes and books back to the home screen. Playback positions and bookmarks stay on the PC.
- **Podcasts** supports show search, RSS or Atom addresses, OPML import and export, episode notes and published chapters. Transfer subscriptions from other podcast apps using OPML.
- **Radio** combines stations saved on Sonos with local favourites, direct streams and the Radio Browser directory.
- **Queue** supports play next, append, drag to reorder, remove and save. Play now replaces the current music queue. A live stream can play separately from it.

### Group, move or switch

Click a room name to control it. Click **+** to have it join the playing group. Click **Group & move → Move here** to move the sound out of the selected room and into another. The other rooms in the original group keep playing. Save regular room combinations as presets.

[![The room mixer with individual volumes and Move here controls](docs/rooms.png)](docs/rooms.png)

### System controls

Adjust bass, treble, balance, loudness, sleep timers, crossfade and alarms. Rename a room, view speaker details and refresh or schedule the Sonos library index. Compatible speakers expose additional settings for TV, line-in, speech enhancement, night sound, an existing Trueplay profile, subwoofers and surrounds.

[![System view showing the selected speaker, sound controls, alarms and library tools](docs/system.png)](docs/system.png)

### What to expect from this preview

The screenshots show the app with fictional playback and speaker data. Tests cover a synthetic 95,001-track index, simulated Sonos requests, audio streaming and seeking, and actual desktop interface playback with generated WAV files in Chromium. The Windows build was cross-compiled. It still needs a run on real Windows hardware with a Sonos household and NAS.

SoYes controls an existing household. Keep the official Sonos app for adding products, stereo or home cinema setup, firmware, Wi-Fi, Trueplay measurement, service accounts, music share credentials and ownership changes. Service catalogues, DRM, model restrictions and speaker queue or codec limits still apply. Desktop listening history and playlists stay on the PC.

**Shortcuts** · Ctrl K searches · G opens rooms · Q opens the queue · Space plays or pauses · ? shows the full list.

[Build, test and package](BUILD.md) · [Third-party notices](NOTICES.txt) · [Installer notices](tools/windows/NOTICE.txt)

SoYes is an independent project. It is unaffiliated with Sonos, Inc.
