import { throwIfAborted } from "../platform/abort";

export const avatarFileAccept = "image/jpeg,image/png,image/webp";
const maxFileSize = 12 * 1024 * 1024;
const maxEncodedBytes = 48 * 1024;
const avatarSize = 192;
const jpegPrefix = "data:image/jpeg;base64,";

async function hasSupportedFormat(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const header = String.fromCharCode(...bytes);
  return header.startsWith("\xff\xd8\xff") || header.startsWith("\x89PNG\r\n\x1a\n") ||
    (header.startsWith("RIFF") && header.endsWith("WEBP"));
}

export async function encodeAccountAvatar(file: File, signal: AbortSignal) {
  if (file.size > maxFileSize) throw new Error("请选择 12 MB 以内的图片。");
  if (!await hasSupportedFormat(file)) throw new Error("请选择 JPEG、PNG 或 WebP 图片。");
  throwIfAborted(signal);
  const image = new Image();
  const url = URL.createObjectURL(file);
  const abort = () => image.removeAttribute("src");
  signal.addEventListener("abort", abort, { once: true });
  try {
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error("无法读取这张图片，请换一张试试。");
    }
    throwIfAborted(signal);
    const { naturalWidth: width, naturalHeight: height } = image;
    const side = Math.min(width, height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = avatarSize;
    const context = canvas.getContext("2d");
    if (!side || !context) throw new Error("无法读取这张图片，请换一张试试。");
    // JPEG has no alpha channel. Give transparent uploads a neutral background.
    context.fillStyle = "white";
    context.fillRect(0, 0, avatarSize, avatarSize);
    context.drawImage(image, (width - side) / 2, (height - side) / 2, side, side, 0, 0, avatarSize, avatarSize);
    for (const quality of [0.86, 0.72, 0.58, 0.44, 0.3, 0.16, 0.05]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (!data.startsWith(jpegPrefix)) break;
      const padding = data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0;
      if ((data.length - jpegPrefix.length) * 3 / 4 - padding <= maxEncodedBytes) return data;
    }
    throw new Error("无法将这张图片压缩到头像大小，请换一张试试。");
  } finally {
    signal.removeEventListener("abort", abort);
    URL.revokeObjectURL(url);
  }
}
