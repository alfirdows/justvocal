// JustVocal — put the cleaned sound back into the video.
// The picture is copied packet by packet (never re-encoded), so its quality is exactly the original.
// Only the sound track is replaced. Output is written as it goes, so long videos do not fill memory.
import { openMedia, MP3_DELAY } from './media.js';

let MB = null, aacReady = null;
const mb = async () => (MB ||= await import('../vendor/mediabunny/mediabunny.min.mjs'));

async function ensureAac(M) {
  if (await M.canEncodeAudio('aac')) return true;
  // Browsers without a built-in AAC encoder get a small open-source one (FFmpeg's, compiled to WASM).
  aacReady ||= import('../vendor/mediabunny/mediabunny-aac-encoder.min.mjs').then((x) => { x.registerAacEncoder(); });
  await aacReady;
  return M.canEncodeAudio('aac');
}

// Collects a file while it is written: pieces are appended in order, and the few header fixes
// written later are applied at the end.
export function collector() {
  const parts = [], patches = [];
  let size = 0;
  return {
    writable: new WritableStream({
      write(chunk) {
        let d = chunk.data.slice(), pos = chunk.position;
        if (pos < size) {
          const n = Math.min(d.byteLength, size - pos);
          patches.push([pos, d.subarray(0, n)]);
          d = d.subarray(n); pos += n;
          if (!d.byteLength) return;
        }
        if (pos > size) parts.push(new Blob([new Uint8Array(pos - size)]));
        parts.push(new Blob([d]));
        size = pos + d.byteLength;
      },
    }),
    blob(type) {
      let b = new Blob(parts);
      for (const [pos, d] of patches) b = new Blob([b.slice(0, pos), d, b.slice(pos + d.byteLength)]);
      return new Blob([b], { type });
    },
  };
}

// Codecs an MP4 file can hold. Others (VP8) go into WebM.
const MP4_CODECS = ['avc', 'hevc', 'vp9', 'av1'];

// Where a cut may start without re-encoding the picture: anywhere in an MP4 (frames before the
// cut are kept hidden), but only on a full frame in a WebM.
export async function cutStart(videoBlob, start) {
  const M = await mb();
  const vt = await new M.Input({ source: new M.BlobSource(videoBlob), formats: M.ALL_FORMATS }).getPrimaryVideoTrack();
  if (!vt || start <= 0 || MP4_CODECS.includes(vt.codec)) return start;
  const k = await new M.EncodedPacketSink(vt).getKeyPacket(start);
  return k ? k.timestamp : 0;
}

// videoBlob: the original file. audioBlob: the cleaned sound. Returns { blob, ext, type }.
// start/end (seconds) copy only that part of the picture; audioBlob must already be that part.
export async function replaceAudio(videoBlob, audioBlob, onProgress = () => {}, { start = 0, end = Infinity } = {}) {
  const M = await mb();
  const input = new M.Input({ source: new M.BlobSource(videoBlob), formats: M.ALL_FORMATS });
  const vt = await input.getPrimaryVideoTrack();
  if (!vt) throw new Error('This file has no picture.');
  const vcodec = vt.codec;
  const dur = Math.min(end, await input.computeDuration()) - start;

  // A plain MP4 (not a fragmented one), so the Photos app and other apps accept it.
  // MP4 for the usual codecs; WebM when the picture is VP8 (which MP4 cannot hold).
  const useMp4 = MP4_CODECS.includes(vcodec);
  const format = useMp4 ? new M.Mp4OutputFormat({ fastStart: false }) : new M.WebMOutputFormat();
  let acodec = null;
  if (useMp4 && await ensureAac(M)) acodec = 'aac';
  else if (await M.canEncodeAudio('opus')) acodec = 'opus';
  if (!acodec || !format.getSupportedVideoCodecs().includes(vcodec)) throw new Error('This browser cannot save this video type. The clean sound is still saved as MP3.');

  const file = collector();
  const output = new M.Output({ format, target: new M.StreamTarget(file.writable, { chunked: true, chunkSize: 8 * 1024 * 1024 }) });
  const vsrc = new M.EncodedVideoPacketSource(vcodec);
  output.addVideoTrack(vsrc, { rotation: vt.rotation });
  const asrc = new M.AudioSampleSource({ codec: acodec, bitrate: 256000 });
  output.addAudioTrack(asrc);
  await output.start();

  const decoderConfig = await vt.getDecoderConfig();
  const sink = new M.EncodedPacketSink(vt);
  const media = await openMedia(audioBlob, { skip: MP3_DELAY });
  const aIt = media.chunks(10)[Symbol.asyncIterator]();
  let aNext = (await aIt.next()).value, aTime = 0, first = true;

  // Feed sound slightly ahead of the picture so both tracks advance together.
  const feedAudioUntil = async (t) => {
    while (aNext && aTime <= t + 2) {
      const { left, right, start } = aNext;
      const data = new Float32Array(left.length * 2);
      data.set(left, 0); data.set(right, left.length);
      const s = new M.AudioSample({ data, format: 'f32-planar', numberOfChannels: 2, sampleRate: 44100, timestamp: start });
      await asrc.add(s);
      s.close();
      aTime = start + left.length / 44100;
      const r = await aIt.next();
      aNext = r.done ? null : r.value;
    }
  };

  let n = 0;
  const from = start > 0 ? await sink.getKeyPacket(start) : undefined;
  const put = async (p) => {
    const pkt = start > 0 ? p.clone({ timestamp: p.timestamp - start }) : p;
    await feedAudioUntil(pkt.timestamp);
    await vsrc.add(pkt, first ? { decoderConfig } : undefined);
    first = false;
    if (++n % 200 === 0) onProgress(Math.max(0, Math.min(0.99, pkt.timestamp / (dur || 1))));
  };
  // Frames are stored in decoding order: one past the end is kept only when an earlier-shown frame needs it.
  let past = [];
  for await (const p of sink.packets(from || undefined)) {
    if (p.timestamp >= end) {
      if (p.type === 'key' || p.timestamp > end + 1) break;
      past.push(p);
      continue;
    }
    for (const x of past) await put(x);
    past = [];
    await put(p);
  }
  await feedAudioUntil(Infinity);
  await output.finalize();
  onProgress(1);
  const type = useMp4 ? 'video/mp4' : 'video/webm';
  return { blob: file.blob(type), ext: useMp4 ? 'mp4' : 'webm', type };
}
