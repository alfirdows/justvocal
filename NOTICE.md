# Credits and licences

JustVocal's own code, design, logo and daf sound were made for this project. The parts below were made by others, who let everyone use them for free under the licences listed. Product names belong to their owners and appear here only as credit. None of them made, sponsors or endorses JustVocal.

| Part | Source | Licence |
|---|---|---|
| ONNX Runtime Web 1.31.1 | https://github.com/microsoft/onnxruntime | MIT ([text](vendor/ort/LICENSE), [its own notices](vendor/ort/ThirdPartyNotices.txt)) |
| Transformers.js 4.3.2 | https://github.com/huggingface/transformers.js | Apache-2.0 ([text](vendor/transformers/LICENSE)) |
| Whisper speech model (downloaded at run time from onnx-community) | https://github.com/openai/whisper | MIT ([text](models/LICENSE-whisper-MIT.txt)) |
| CED-tiny sound-detector model (ONNX by k2-fsa/sherpa-onnx) | https://huggingface.co/mispeech/ced-tiny | Apache-2.0, as declared on the model page (the authors' separate training code is GPL-3.0 and is not used here) |
| Voc_FT voice model (ONNX by k2-fsa/sherpa-onnx) | https://github.com/Anjok07/ultimatevocalremovergui, by Anjok07, aufr33 and contributors | See "Voice model" below |
| lamejs 1.2.7 (MP3), unmodified | https://github.com/shijinyu/lamejs, based on LAME, https://lame.sourceforge.net | LGPL-3.0 ([LGPL](vendor/lame/LICENSE-LGPL-3.0.txt), [GPL](vendor/lame/LICENSE-GPL-3.0.txt)) |
| Mediabunny | https://github.com/Vanilagy/mediabunny | MPL-2.0 ([text](vendor/mediabunny/LICENSE)) |
| Mediabunny AAC encoder 1.66.5, unmodified (used only when the browser has none) | https://github.com/Vanilagy/mediabunny, contains FFmpeg's AAC encoder, https://ffmpeg.org | MPL-2.0 wrapper; FFmpeg part LGPL-2.1-or-later ([text](vendor/mediabunny/LICENSE-LGPL-2.1.txt)) |
| Inter font | https://github.com/rsms/inter | SIL OFL 1.1 ([text](vendor/fonts/LICENSE-Inter.txt)) |
| IBM Plex Sans Arabic font | via @fontsource | SIL OFL 1.1 ([text](vendor/fonts/LICENSE-IBM-Plex-Sans-Arabic.txt)) |
| Caption fonts: Amiri, Cairo, Reem Kufi, Noto Naskh Arabic, Lora | via @fontsource | SIL OFL 1.1 (texts in `vendor/fonts/cap/`) |
| Lucide icons | https://github.com/lucide-icons/lucide | ISC, some MIT ([text](vendor/LICENSE-lucide.txt)) |

## Voice model

The model's authors write: "For all third-party application developers who wish to use UVR's code or models, please honor the MIT license by providing credit to UVR and its developers." This page is that credit. The same project also says that its MIT licence file covers its code only and that each model keeps its own licence, and no separate licence for this model was found (checked 2026-12-24). Treat this as permission with credit, not as a confirmed licence, and settle it before any wider launch.
