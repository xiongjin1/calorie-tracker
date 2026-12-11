/**
 * Compresses an uploaded/captured photo into:
 * 1) A balanced JPEG base64 string (max 1152px, capped ~350KB) for fast, reliable Vision AI APIs
 * 2) A tiny thumbnail data URL (max 160px) for saving in localStorage meal logs
 */
export interface CompressedImage {
  apiBase64: string; // raw base64 without data:image/jpeg;base64, prefix
  apiDataUrl: string;
  thumbDataUrl: string;
  mimeType: 'image/jpeg';
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    const timer = setTimeout(() => {
      URL.revokeObjectURL(url);
      reject(new Error('图片读取超时，请换一张照片或重新拍摄'));
    }, 15000);

    img.onload = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      reject(new Error('无法读取该图片格式，请重新拍照或选择 JPG/PNG 图片'));
    };
    img.src = url;
  });
}

function resizeToDataUrl(
  img: HTMLImageElement,
  maxSide: number,
  quality: number
): string {
  const { naturalWidth: w, naturalHeight: h } = img;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const targetW = Math.max(1, Math.round(w * scale));
  const targetH = Math.max(1, Math.round(h * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('无法初始化图片画布');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressFoodImage(file: File): Promise<CompressedImage> {
  const img = await loadImage(file);
  // Start at 1152px @ 0.82 (clear enough for nutrition labels, fast to upload on mobile)
  let apiDataUrl = resizeToDataUrl(img, 1152, 0.82);
  // If still large (> 450KB data URL), compress a bit more so VL APIs don't time out
  if (apiDataUrl.length > 450_000) {
    apiDataUrl = resizeToDataUrl(img, 1024, 0.72);
  }
  const thumbDataUrl = resizeToDataUrl(img, 160, 0.65);
  const apiBase64 = apiDataUrl.replace(/^data:image\/\w+;base64,/, '');

  return {
    apiBase64,
    apiDataUrl,
    thumbDataUrl,
    mimeType: 'image/jpeg',
  };
}
