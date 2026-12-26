import { deflateSync } from "node:zlib";
import sharp from "sharp";

function crc32(bytes: Buffer) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) !== 0 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer) {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])));
  return Buffer.concat([length, typeBytes, data, checksum]);
}

/** Makes a valid 1x1 PNG padded with a legal ancillary text chunk. */
export async function makePngOfExactSize(targetSize: number) {
  const base = await sharp({
    create: {
      width: 1,
      height: 1,
      channels: 3,
      background: { r: 70, g: 110, b: 150 },
    },
  }).png().toBuffer();

  const iendOffset = base.lastIndexOf(Buffer.from("IEND", "ascii")) - 4;
  if (iendOffset < 8 || targetSize <= base.length + 12 + 8) {
    throw new Error("Requested PNG size is too small for the fixture.");
  }

  const textLength = targetSize - base.length - 12;
  const keyword = Buffer.from("Padding\0", "latin1");
  const textData = Buffer.concat([keyword, Buffer.alloc(textLength - keyword.length, 0x41)]);
  const padded = Buffer.concat([
    base.subarray(0, iendOffset),
    pngChunk("tEXt", textData),
    base.subarray(iendOffset),
  ]);

  if (padded.length !== targetSize) throw new Error("PNG fixture size calculation failed.");
  return padded;
}

export async function makeAnimatedWebp() {
  const width = 8;
  const height = 8;
  const frameCount = 2;
  const pixels = Buffer.alloc(width * height * frameCount * 4);
  for (let pixel = 0; pixel < width * height * frameCount; pixel += 1) {
    const frame = Math.floor(pixel / (width * height));
    const offset = pixel * 4;
    pixels[offset] = frame === 0 ? 240 : 20;
    pixels[offset + 1] = frame === 0 ? 30 : 210;
    pixels[offset + 2] = 40;
    pixels[offset + 3] = 255;
  }

  return sharp(pixels, {
    raw: { width, height: height * frameCount, channels: 4, pageHeight: height },
  }).webp({ delay: [100, 100], loop: 0 }).toBuffer();
}

function apngFrame(width: number, height: number, color: [number, number, number, number]) {
  const scanlines = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * (1 + width * 4);
    scanlines[rowOffset] = 0;
    for (let x = 0; x < width; x += 1) {
      const pixelOffset = rowOffset + 1 + x * 4;
      scanlines[pixelOffset] = color[0];
      scanlines[pixelOffset + 1] = color[1];
      scanlines[pixelOffset + 2] = color[2];
      scanlines[pixelOffset + 3] = color[3];
    }
  }
  return deflateSync(scanlines);
}

function frameControl(sequence: number, width: number, height: number) {
  const control = Buffer.alloc(26);
  control.writeUInt32BE(sequence, 0);
  control.writeUInt32BE(width, 4);
  control.writeUInt32BE(height, 8);
  control.writeUInt32BE(0, 12);
  control.writeUInt32BE(0, 16);
  control.writeUInt16BE(1, 20);
  control.writeUInt16BE(10, 22);
  control[24] = 0;
  control[25] = 0;
  return control;
}

/** Minimal two-frame APNG; the acTL chunk is what identifies animation in PNG. */
export function makeAnimatedApng() {
  const width = 8;
  const height = 8;
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const animationControl = Buffer.alloc(8);
  animationControl.writeUInt32BE(2, 0);
  animationControl.writeUInt32BE(0, 4);

  const secondFrameData = Buffer.alloc(4);
  secondFrameData.writeUInt32BE(2, 0);

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("acTL", animationControl),
    pngChunk("fcTL", frameControl(0, width, height)),
    pngChunk("IDAT", apngFrame(width, height, [240, 30, 40, 255])),
    pngChunk("fcTL", frameControl(1, width, height)),
    pngChunk("fdAT", Buffer.concat([secondFrameData, apngFrame(width, height, [20, 210, 40, 255])])),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}
