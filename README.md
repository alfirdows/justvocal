# JustVocal

Remove music from audio and video and keep only the voice. Free, private, and everything runs in the browser on the user's own device. Nothing is uploaded.

Site: https://alfirdows.github.io/justvocal/

## What it does
- **Music lock:** a sound detector (CED, AudioSet classes) listens for instruments. Files with music are locked until cleaned.
- **Music remover:** an MDX-Net vocal model keeps the voice and removes everything else. Only the parts with music are processed, so a lecture with a short intro is fast.
- **Voice check:** singing by women is blocked (a careful guess, with a "this is a man or a child" correction). Talks by women play with a gentle reminder.
- **Words:** Whisper reads the words with timestamps. Bad words get a soft beep (or silence). Songs whose lyrics are clearly about zina, violence, intoxicants or mocking religion are blocked. Lectures are never blocked for naming a sin.
- Library on the device (OPFS + IndexedDB), player with Studio Voice, speed and resume, trim, MP3 export, backup and restore, link helper, offline app, Android "Share to".

## Running locally
Serve the folder over http(s) (for example `python3 -m http.server`) and open `index.html`. The service worker adds the COOP/COEP headers that let the AI engine use several cores.

## Credits and licences of third-party parts
See [NOTICE.md](NOTICE.md). The JustVocal code and design are © the owner, all rights reserved.
