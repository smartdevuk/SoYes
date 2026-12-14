# SoYes

[SoYes website](https://soyes.app/) · [Screenshots](https://soyes.app/#screenshots) · [All releases](https://github.com/smartdevuk/SoYes/releases)

Free and open source. [MIT licence](LICENSE) for SoYes code. No SoYes account or subscription is required.

**A Windows controller for Sonos and the music on your network.** Pick a room, start a mix and bring in another speaker without leaving your library.

**[Download SoYes Setup for Windows x64](https://github.com/smartdevuk/SoYes/releases/download/v3.5.1/SoYes-Setup-3.5.1-x64.exe)** · [Portable ZIP](https://github.com/smartdevuk/SoYes/releases/download/v3.5.1/SoYes-3.5.1-windows-x64.zip) · [Checksums](downloads/SHA256SUMS) · [Setup and troubleshooting](GUIDE.md)

SoYes 3.5.1 supports Windows 10 and 11 x64 with the [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). Setup installs for your Windows account, adds a Start menu shortcut and offers an optional desktop shortcut. The installer and application are unsigned.

[![SoYes playing After Dark, with two rooms linked, six Quick Play mixes, recently played items and the queue](docs/home.png)](docs/home.png)

### First listen

1. Close SoYes if it’s already running, open **SoYes-Setup-3.5.1-x64.exe** and select **Install**. For the portable edition, extract the ZIP and open **SoYes.exe**. Both editions use the same settings and index.
2. Connect to the same private network as your Sonos system. Allow private network access if Windows prompts. You can also choose **This PC** for local listening.
3. In **Settings → Add music**, paste a folder that opens in File Explorer, for example `\\NAS\Music`. Choose **Save & scan**. Add audiobooks as a separate folder.
4. Pick a room, check the volume and click a **Quick Play** mix. Right-click it to preview the selection or save it as a playlist.

**[Check for updates](GUIDE.md#check-for-updates)** in Settings. Optionally check once a day while SoYes is open. You choose when to install a release.

## A few things to try

- **Fit a mix to the time you have.** Pick 20 minutes in Quick Play. SoYes chooses whole songs from your library, shows the total and lets you save the result. See estimated start times in a normal playing queue.
- **Answer the door.** Press **V** to turn the playing group down for a moment. Press it again to restore just the rooms that still have the quieter levels.
- **Set up breakfast once.** Save your rooms, volumes, optional music, EQ and sleep timer in a scene. Review the changes before moving rooms or raising levels.
- **See what’s playing around the house.** Open **Speakers** for separate playback controls, or confirm **Pause all**.
- **Watch with Sonos.** Open **Video** for YouTube and local files, full screen, preview scrubbing, subtitles and [room-by-room timing](GUIDE.md#video-sync). You can also share a browser tab.

[![SoYes planning a mix with whole tracks to fit 15 minutes](docs/timed.png)](docs/timed.png)

## Watch with Sonos

[![SoYes Video with local movies, YouTube search, the selected rooms and picture timing](docs/video.png)](docs/video.png)

Choose **Video → Try the 20s clip** to check lip sync without downloading a file. Check the room volume, connect the soundtrack and use **Measure** for a starting estimate. Connecting replaces the current source. You can also [download the timing clip](docs/SoYes-Sync-Check.mp4).

The chime should sound as the dot crosses the centre. If the dot gets there first, delay the picture a little more. If you hear the chime first, bring it forward. SoYes remembers the setting for the main room. [How it works and what can affect it](GUIDE.md#video-sync)

**Syncing with Sonos** shows how long until the picture starts. Watch the ring count down in seconds and milliseconds after pressing Play or jumping to another scene. This works for both local files and YouTube.

[![The SoYes player counting down to the start of the picture with a 5400 ms room delay](docs/film.png)](docs/film.png)

**[Watch YouTube in SoYes](GUIDE.md#watch-youtube-in-soyes).** Choose a room and open **Video**. Search by name or paste a link, including a start time. Pick a video and choose **Measure** to match three chimes to your speakers, or **Play on** to start watching. Switch to full screen, scrub or jump ten seconds in either direction. Your YouTube picture delay is saved per room, up to seven seconds.

Public recordings play directly in the SoYes player. The signed-out interface is unofficial and some videos may be unavailable. For another website, see [sharing a browser tab](GUIDE.md#watch-a-browser-tab-beta).

## Listen together

Use **Speakers → Listen together** on a trusted home network. Share a mix or playlist. Friends scan a code and vote from a browser. Only you can put a pick in the Sonos queue. No guest account, app download or hosted room is needed.

Want a kitchen remote? Give a trusted person the separate **Tablet remote** code. Use an iPad, an Android tablet or a phone to see the queue, change tracks and request volume up to your chosen group limit. Leave the computer awake. **Sharing** takes you back to the controls from any page.

[![The responsive tablet remote with now playing, volume, queue and voting](docs/tablet.png)](docs/tablet.png)

Anyone with a link on the network has its permissions. Local HTTP is unencrypted. End sharing to revoke both codes. They also expire after four hours. [How sharing works](GUIDE.md#listen-together) · [Guest view](docs/guest.png) · [Host view](docs/together.png) · [Room scene](docs/scene.png)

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

### Testing and compatibility

Screenshots show fictional listening data. Tests include a 95,001-track index, simulated speaker commands, local audio and guest sessions. Windows tests cover the per-user installer, repair and removal on a disposable runner, including profile preservation. The local tests exercise folder scans and audio in Chromium. The installer and app remain unsigned. Real Sonos playback, network shares and room timing still need listening checks.

SoYes controls an existing household. Keep the official Sonos app for adding products, stereo or home cinema setup, firmware, Wi-Fi, Trueplay measurement, service accounts, music share credentials and ownership changes. Service catalogues, DRM, model restrictions and speaker queue or codec limits still apply. Desktop listening history and playlists stay on the PC.

**Shortcuts** · Ctrl K searches · G opens rooms · V lowers or restores the group · Q opens the queue · Space plays or pauses · ? shows the full list.

[Build, test and package](BUILD.md) · [Third-party notices](NOTICES.txt) · [Installer notices](tools/windows/NOTICE.txt)

The [SoYes website source](site/) lives here too. You can [run the site locally](SITE.md), try the mix selector with sample songs and rebuild the captioned tour.

SoYes is an independent project. It is unaffiliated with Sonos, Inc.
