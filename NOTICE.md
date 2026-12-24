# Third-party parts

| Part | Source | Licence |
|---|---|---|
| ONNX Runtime Web | microsoft/onnxruntime | MIT |
| Transformers.js | huggingface/transformers.js | Apache-2.0 |
| Whisper model (downloaded at run time) | openai/whisper, onnx-community | MIT |
| CED sound-event model | RicherMans/CED (ONNX by k2-fsa/sherpa-onnx) | Apache-2.0 |
| MDX-Net vocal model (UVR-MDX-NET-Voc_FT) | [Ultimate Vocal Remover (UVR)](https://github.com/Anjok07/ultimatevocalremovergui) by Anjok07, aufr33 and the UVR community (ONNX by k2-fsa/sherpa-onnx) | MIT, with credit to UVR and its developers |
| lamejs (MP3) | @breezystack/lamejs | LGPL-3.0 |
| Mediabunny | Vanilagy/mediabunny | MPL-2.0 |
| Inter font | rsms/inter | SIL Open Font License 1.1 |
| Lucide icons | lucide-icons/lucide | ISC |
| FFmpeg.wasm (converter for rare formats, loaded only when needed) | ffmpegwasm/ffmpeg.wasm 0.12.10; core built from FFmpeg | wrapper MIT; core GPL-2.0-or-later (source: https://github.com/ffmpegwasm/ffmpeg.wasm and https://ffmpeg.org) |
| IBM Plex Sans Arabic font | IBM via @fontsource/ibm-plex-sans-arabic | SIL Open Font License 1.1 |
| Mediabunny AAC encoder (used only when the browser has none) | @mediabunny/aac-encoder 1.66.5, wraps FFmpeg's AAC encoder | MPL-2.0 wrapper; FFmpeg code LGPL-2.1-or-later |
| Caption fonts: Amiri, Cairo, Reem Kufi, Noto Naskh Arabic, Lora | Google Fonts via @fontsource | SIL Open Font License 1.1 |
| Daf sound | Synthesised in js/daf.js (original, no samples) | Part of this project |

## Credit
The music remover uses a model from **Ultimate Vocal Remover (UVR)**. Thank you to UVR and its developers.

## Licence texts and source code
- FFmpeg core (`vendor/ffmpeg/core/`): GPL-2.0-or-later, `vendor/ffmpeg/core/COPYING.GPLv2.txt`. It is the unchanged `@ffmpeg/core` package from npm. Source and build steps: https://github.com/ffmpegwasm/ffmpeg.wasm/tree/v0.12.10 and https://ffmpeg.org/download.html
- ffmpeg.wasm wrapper: MIT, `vendor/ffmpeg/LICENSE-ffmpeg.wasm.txt`
- Mediabunny AAC encoder: `vendor/mediabunny/LICENSE` and `vendor/mediabunny/COPYING.LGPLv2.1-ffmpeg-aac.txt`. Source: https://github.com/Vanilagy/mediabunny
- lamejs: `vendor/lame/LICENSE`, `COPYING.LGPLv3.txt` and `COPYING.GPLv3.txt` in the same folder. Source: https://www.npmjs.com/package/@breezystack/lamejs
- ONNX Runtime Web: `vendor/ort/LICENSE-onnxruntime.txt`
- Others: next to each part in `vendor/`.
