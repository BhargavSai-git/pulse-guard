import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const modelsDir = path.join(rootDir, 'public', 'mediapipe', 'models');
const avatarModelsDir = path.join(rootDir, 'public', 'models');
const wasmTargetDir = path.join(rootDir, 'public', 'mediapipe', 'wasm');
const wasmSourceDir = path.join(rootDir, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');

const MODELS = [
  {
    name: 'pose_landmarker_lite.task',
    url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  },
  {
    name: 'face_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task',
  },
  {
    name: 'hand_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task',
  },
];

const ROCKETBOX_ZIP_URL =
  'https://github.com/ch-bas/rocketbox-threejs/releases/download/v0.1.4/rocketbox-threejs-mid.zip';
const AVATAR_FILES = ['Business_Male_01.mid.glb', 'Business_Female_01.mid.glb'];

async function copyWasm() {
  await fs.mkdir(wasmTargetDir, { recursive: true });
  const entries = await fs.readdir(wasmSourceDir);
  for (const entry of entries) {
    const src = path.join(wasmSourceDir, entry);
    const dest = path.join(wasmTargetDir, entry);
    await fs.copyFile(src, dest);
  }
  console.log(`Copied ${entries.length} WASM runtime files to public/mediapipe/wasm`);
}

async function downloadModels() {
  await fs.mkdir(modelsDir, { recursive: true });
  for (const model of MODELS) {
    const dest = path.join(modelsDir, model.name);
    try {
      const stat = await fs.stat(dest);
      if (stat.size > 100_000) {
        console.log(`Skipping ${model.name} (already cached: ${(stat.size / 1e6).toFixed(2)} MB)`);
        continue;
      }
    } catch {
      // File doesn't exist yet
    }

    console.log(`Downloading ${model.name}...`);
    const res = await fetch(model.url);
    if (!res.ok) {
      throw new Error(`Failed to download ${model.name}: ${res.status} ${res.statusText}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(dest, buf);
    console.log(`Saved ${model.name} (${(buf.length / 1e6).toFixed(2)} MB)`);
  }
}

async function fetchByteRange(url, start, end) {
  const res = await fetch(url, {
    headers: { Range: `bytes=${start}-${end}` },
  });
  if (!res.ok && res.status !== 206) {
    throw new Error(`Range request failed (${res.status}) for ${url}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

async function downloadRocketboxAvatars() {
  await fs.mkdir(avatarModelsDir, { recursive: true });
  const missing = [];
  for (const fileName of AVATAR_FILES) {
    const dest = path.join(avatarModelsDir, fileName);
    try {
      const stat = await fs.stat(dest);
      if (stat.size > 400_000) {
        console.log(`Skipping ${fileName} (already cached: ${(stat.size / 1e6).toFixed(2)} MB)`);
        continue;
      }
    } catch {
      // Missing
    }
    missing.push(fileName);
  }

  if (missing.length === 0) return;

  console.log(`Extracting ${missing.join(', ')} from Rocketbox release via HTTP Range...`);
  const head = await fetch(ROCKETBOX_ZIP_URL, { method: 'HEAD' });
  if (!head.ok) {
    throw new Error(`HEAD failed for Rocketbox release: ${head.status}`);
  }
  const totalBytes = Number(head.headers.get('content-length'));
  const tailLen = Math.min(65536, totalBytes);
  const tail = await fetchByteRange(ROCKETBOX_ZIP_URL, totalBytes - tailLen, totalBytes - 1);

  const eocdSig = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  const eocdIdx = tail.lastIndexOf(eocdSig);
  if (eocdIdx < 0) {
    throw new Error('Could not locate ZIP End of Central Directory');
  }

  const cdSize = tail.readUInt32LE(eocdIdx + 12);
  const cdOffset = tail.readUInt32LE(eocdIdx + 16);
  const cd = await fetchByteRange(ROCKETBOX_ZIP_URL, cdOffset, cdOffset + cdSize - 1);

  let pos = 0;
  const targets = new Set(missing);
  while (pos < cd.length && targets.size > 0) {
    if (cd.readUInt32LE(pos) !== 0x02014b50) break;
    const compMethod = cd.readUInt16LE(pos + 10);
    const compSize = cd.readUInt32LE(pos + 20);
    const fnLen = cd.readUInt16LE(pos + 28);
    const exLen = cd.readUInt16LE(pos + 30);
    const cmLen = cd.readUInt16LE(pos + 32);
    const localOffset = cd.readUInt32LE(pos + 42);
    const entryName = cd.subarray(pos + 46, pos + 46 + fnLen).toString('utf8');
    pos += 46 + fnLen + exLen + cmLen;

    if (!targets.has(entryName)) continue;

    const localChunk = await fetchByteRange(
      ROCKETBOX_ZIP_URL,
      localOffset,
      localOffset + 30 + fnLen + 512 + compSize
    );
    const lFnLen = localChunk.readUInt16LE(26);
    const lExLen = localChunk.readUInt16LE(28);
    const compressedData = localChunk.subarray(30 + lFnLen + lExLen, 30 + lFnLen + lExLen + compSize);
    const output =
      compMethod === 8 ? zlib.inflateRawSync(compressedData) : compressedData;

    await fs.writeFile(path.join(avatarModelsDir, entryName), output);
    console.log(`Saved ${entryName} (${(output.length / 1e6).toFixed(2)} MB)`);
    targets.delete(entryName);
  }
}

async function main() {
  await copyWasm();
  await downloadModels();
  await downloadRocketboxAvatars();
  console.log('MediaPipe and 3D avatar local assets ready.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
