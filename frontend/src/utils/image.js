/** Client-side avatar processing: validate, centre-crop to a square, downscale, return a JPEG data URL. */
export const MAX_AVATAR_BYTES = 8 * 1024 * 1024;

export async function fileToAvatar(file, size = 256) {
  if (!file) throw new Error("No file selected.");
  if (!/^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
    throw new Error("Choose a PNG, JPG, WebP or GIF image.");
  }
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error("That image is larger than 8 MB. Choose a smaller one.");
  }

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("That file could not be read as an image."));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error("That image has no visible area.");
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0b0c0f";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(
      img,
      (img.naturalWidth - side) / 2,
      (img.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      size,
      size
    );
    return canvas.toDataURL("image/jpeg", 0.88);
  } finally {
    URL.revokeObjectURL(url);
  }
}
