# Listening with SoYes

## Install on Windows

Download [SoYes Setup for Windows x64](https://github.com/smartdevuk/SoYes/raw/refs/heads/main/downloads/SoYes-Setup-0.2.0-x64.exe). The installer and application are unsigned previews. Check the SHA-256 of the download against [SHA256SUMS](downloads/SHA256SUMS). From the download directory in PowerShell, run

```powershell
Get-FileHash .\SoYes-Setup-0.2.0-x64.exe -Algorithm SHA256
```

Close any running copy of SoYes and run Setup. Choose the optional desktop shortcut if you want one. Setup installs for your account in `%LOCALAPPDATA%\Programs\SoYes`. Launch SoYes from Start. Installation does not require an administrator account or change your firewall settings.

SoYes requires Windows 10 or 11 x64 with Microsoft Edge WebView2. If Setup cannot find WebView2, it will offer to open [Microsoft’s download page](https://developer.microsoft.com/en-us/microsoft-edge/webview2/). Install the Evergreen Runtime and run Setup again.

The [portable ZIP](https://github.com/smartdevuk/SoYes/raw/refs/heads/main/downloads/SoYes-0.2.0-windows-x64.zip) contains the same application. Extract the ZIP and launch **SoYes.exe**. Both editions read the same profile, so you can move from portable to installed without reimporting the library.

To remove an installed copy, close SoYes and select **SoYes → Uninstall** in Windows Settings under **Apps**. Your music, playlists and profile in `%LOCALAPPDATA%\SoYes` remain available. To remove the portable edition, delete the extracted copy.

## Connect speakers

Open **Speakers**. Discovery runs automatically on the private IPv4 interfaces of your Windows PC. If you know one speaker’s address, type that address in the discovery box and choose **Discover**. The address can be found in your router’s connected device list. SoYes can use it to find the rest of the household.

If nothing appears, check that both devices are on the same home network. Guest Wi-Fi, client isolation, VPN routing and a firewall can interfere with discovery. Allow the app on trusted private networks only. No router port forwarding is required.

- Click a room name to select it. This changes the controls without moving sound.
- Click **+** to join that room to the selected group. Click its tick to separate it. Group changes happen immediately.
- Press **G** for **Move here**. SoYes asks the destination to join first, then releases the original room. A room leading a separate group must be ungrouped before it can join. A failed handoff can leave both rooms together. Check the ticks before trying again.
- Adjust one room with its own slider. The bottom slider adjusts the selected group. Check each room’s level before grouping.
- **Save current** stores the group by speaker identifiers. A preset changes membership and leaves volume alone.
- **This PC** is a separate player. Switching controls between PC and Sonos does not stop either player. PC audio cannot join a Sonos group.

## A few minutes or a whole evening

**Quick Play → Fit to time** chooses whole songs for a 10–60 minute window. Pick a mix and a length, then select **Preview**. The time beside the title is the sum of the selected tracks. Change the length, use **New mix** to draw a different sample or save the result as a playlist. SoYes prefers songs outside the last 50 tracks in its local history when the fit is close. It skips unknown lengths and duplicate artist/title pairs. Crossfade, repeat, interruptions and inaccurate tags can change the finish time.

**Full queue** shows estimated start times for loaded tracks after the current song during sequential playback. Estimates stop at unknown lengths. Shuffled queues, live streams and paused playback have no prediction.

## Around the house

**Speakers → Rooms** shows a card for each group when there is more than one. Select a card to control that group or use its play button. **Pause all** asks before sending commands. A live station may stop.

**Quiet for a moment** lowers audible rooms in the selected group to about one third of their levels. Use **Restore volume** in the same group to bring them back. Press **V** outside a text field to lower or restore the selected Sonos group from any page. Speakers that moved, were muted or no longer have the lowered level are skipped. The app keeps this temporary memory only while it is running.

**Speakers → Scenes → Save this group** saves the current members, individual levels and optional EQ, music and sleep timer. For example, make a breakfast scene for the kitchen and living room with a saved playlist. Pick **Keep current source** to leave playback in the main room unchanged. Saved scenes also appear on Home.

When running a scene, check the proposed changes. Extra members may leave the main group. A room leading an unrelated group must be separated first. Music can replace the queue. Muted rooms stay muted. If a speaker drops off the network, check the group before retrying because some changes may already have completed.

## Listen together

Use **Speakers → Listen together** on a trusted home network. Select a Sonos room first. Choose either or both of the following options.

- **Guest votes** shares up to 100 songs from a Quick Play mix or 500 indexed tracks from one playlist. Scan the guest code on a phone. Each device address gets three votes. Tap a heart again to withdraw it. Only the host can add a pick with **Queue** or **Play next**. Adding a song releases its votes. A vote by itself never interrupts playback.
- **Tablet remote** opens a touch player in a browser on iPad, Android or another computer. It can play, pause, skip, view upcoming songs and, if enabled, request group volume up to your chosen value. This limit applies to that remote’s requests. Individual speaker levels and other controllers can differ. **Show player only** hides the list. If you also enabled voting, the remote can vote too.

Choose **Start sharing** and give each person the correct code. SoYes creates a temporary web address on this computer. Keep it awake and on the same private network as the speakers and guests. Guest-network isolation, VPNs, container networking and firewall rules can prevent access. Never forward this port to the internet.

The room name, current song and selected list are visible to people with a link. The remote can also see upcoming songs from the active queue. The local HTTP connection is unencrypted. Links are secret and disappear from the browser address bar after opening. Refreshing the page requires another scan. Voting uses the device address in memory. People sharing one address share a vote allowance.

The **Sharing** indicator in the top bar takes you back to this session. **End sharing** disables both codes. Closing the desktop app or reaching four hours ends access too. The Sonos queue stays in place. Changes to group membership suspend remote commands. End the link before regrouping or changing networks.

## Video sync

1. Choose the speakers and check their volume. Open **Speakers → Rooms → Sync a local video** and choose a file this computer can play. Try a local MP4 with H.264 video and stereo AAC sound. Codec and Web Audio support depend on the desktop webview. Protected video and other apps’ playback are outside this feature.
2. **Connect soundtrack** replaces the group’s current source with a temporary MP3 stream. Only the chosen file’s audio goes to the speaker. The picture stays on this computer. Keep the window open. No microphone, screen recording or external encoder is required.
3. When the player connects, choose **Measure**. Tap **I hear it** at the first sound of each of three double notes. The middle tap time, less a rough 180 ms reaction allowance, gives a starting estimate. Inconsistent taps prompt a retry. Choose **Check timing** to compare the first note with a pulse on the screen. If the button lights up first, choose **Later**. If you hear the note first, choose **Earlier**. Repeat until they line up.
4. Apply the result and press **Play**. If the picture arrives first, raise the picture delay. If sound arrives first, lower it. The slider adjusts in 10 ms steps between 0 and 8 seconds. Arrow buttons nudge it by 50 ms. This computer remembers the setting for the main room.

Sonos buffers live audio. Video sync delays the picture to follow it. A pause or seek can take the same time to reach the screen. Recheck after regrouping or a network change. Closing the player ends the local relay and checks the current source before asking Sonos to stop. The previous source does not automatically resume.

## Music and audiobooks

In File Explorer, open the network folder and sign in to the share if required. Copy the folder path into **Settings → Add music**. For example, a library might contain `\\NAS\Music\Artist\Album\01 - Title.flac`. In that case add `\\NAS\Music`. Add a separate root for **Audiobooks**. Click **Save & scan**. Removing a folder from this list drops it from the index without deleting the files.

The initial tag and artwork scan can take a long time over Wi-Fi. Leave SoYes open. It checkpoints a large import and shows the file count in Settings. Subsequent scans reuse metadata. Unavailable folders retain earlier entries until a successful scan. Open Settings to see any folder errors. A rescan here is separate from a Sonos index update in **System**.

Music can be browsed by album, artist, song, folder, genre and decade. Quick Play uses tags, artist names and seasonal keywords. Missing or inconsistent tags affect matching. M3U and M3U8 playlists must refer to indexed music files. Cover images can come from tags or artwork files such as cover.jpg and folder.jpg.

SoYes finds the audio files independently of the speakers’ index. A playback request can send up to 1,000 entries to the queue at once. For large collections, open a collection and choose a page. Speaker capacity still applies. **Play now** starts a new music queue. **Play next** and **Add to queue** preserve the existing queue. Save a queue as a local playlist to retain durable references to your indexed files.

The position strip uses measured loudness for eligible MP3, FLAC or PCM WAV files. Long files, unavailable audio and unsupported formats use a repeating progress graphic. Click or drag the strip to seek when a duration is available. Some streams do not support seeking.

For an audiobook, choose a book or folder to start its chapters in order. Select a chapter to start there. **Continue** shows partially played chapters. The bookmark icon in the player saves the current position in **Recently played**. DRM-protected downloads are unsupported. M4B support depends on the underlying codec and player. SoYes treats an audiobook file as one track.

### Two ways to reach the speakers

| Setting | Behaviour |
| --- | --- |
| Default PC streaming | SoYes reads the file under your Windows account and streams it over the local network to known speaker addresses. Keep the PC awake and the app running. Closing it invalidates temporary queue links. |
| Direct network shares | For a UNC path such as `\\NAS\Music`, the speaker reads the file using access already configured in Sonos. Once the queue has loaded it can continue without the PC. Local and mapped drives still use PC streaming. |

If direct mode fails, check the share and permissions in the Sonos app, or turn off direct mode and start the track again. If PC streaming fails, check private network access for the executable and try a common MP3. The app does not transcode audio.

## Podcasts and radio

Export subscriptions from SoYes for Android or another podcast app. Copy the OPML file to Windows and choose **Podcasts → Import OPML**. Alternatively, enter a show name or feed URL, choose **Search**, open a show and subscribe. SoYes refreshes stale subscriptions while running and can import up to 300 feeds. Episode availability follows the publisher’s feed.

Click an episode cover to play, or its title for notes, published chapters and resume controls. If direct playback fails, choose **Play via PC** in the episode menu. Playback speed is available on this PC. A podcast sent to Sonos plays at normal speed. Stream compatibility and seeking vary by publisher.

Use **Radio** to search UK or worldwide stations or paste a direct audio URL. A station’s website address is usually different from its stream URL. Use the heart to save a local shortcut. **Sonos library** lists favourites, stations, radio shows, playlists and the native music index supplied by the speaker. A service shortcut that cannot be played directly may offer **Find episodes**. Some services require their original app.

## Storage and connections

The programme stores library metadata, preferences, bookmarks, playlists, history, subscriptions and WebView2 data under `%LOCALAPPDATA%\SoYes`. These files can contain private addresses or subscription links. Keep them and OPML exports private. Copy the folder while the app is closed to back it up. The original audio stays where it is.

Control traffic and PC audio use local HTTP. The controller window is served on a temporary loopback address. A separate media listener opens on the speaker-facing private network interface when required, with random links checked against known speaker addresses. Direct mode passes network paths to the speakers. A direct podcast or radio URL can include a token and is sent to the selected speaker.

Directory searches contact Apple Podcasts or Radio Browser. Subscriptions, notes, images and streams contact their publishers. Normal music library searches run locally. Speaker administration changes the actual system. Alarm edits and changes to speaker buttons, room names and sound settings affect other controllers too.
