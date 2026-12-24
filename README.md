# JustVocal

Remove music from your own audio and video and keep only the voice. Free, private, and everything runs in the browser on the user's own device. Nothing is uploaded.

Site: https://alfirdows.github.io/justvocal/

## What it does
- **Music lock:** a sound detector (CED, AudioSet classes) listens for instruments. Files with music are locked until cleaned.
- **Music remover:** an MDX-Net vocal model keeps the voice and removes everything else. Only the parts with music are processed, so a lecture with a short intro is fast.
- **Voice check:** songs likely sung by a woman show a kind reminder first, then the listener chooses. Talks by women play with a gentle reminder.
- **Words:** Whisper reads the words with timestamps. Bad words get a soft beep (or silence). Songs whose lyrics are clearly about zina, violence, intoxicants or mocking religion are blocked. Lectures are never blocked for naming a sin.
- Library on the device (OPFS + IndexedDB), player with a fuller-voice option, speed and resume, trim, MP3 export, backup and restore, direct file links, offline app, receives files shared from other apps.

## Running locally
Serve the folder over http(s) (for example `python3 -m http.server`) and open `index.html`. The service worker adds the COOP/COEP headers that let the AI engine use several cores.

## Credits and licences of third-party parts
See [NOTICE.md](NOTICE.md). The JustVocal code and design are © the owner, all rights reserved.
