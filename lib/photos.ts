// 사진을 보내기 전에 브라우저에서 줄인다. 다시 그리므로 사진에 숨은 위치 정보도 사라진다.

export const MAX_PHOTOS = 3;
/** 사진 1장의 한도. 3장을 합쳐도 Vercel의 요청 한도(4.5MB)를 넘지 않는다 */
export const MAX_PHOTO_BYTES = 1_300_000;

export type Photo = { id: string; blob: Blob; url: string };

const SIZES = [
  { longest: 2000, quality: 0.85 },
  { longest: 1600, quality: 0.75 },
  { longest: 1200, quality: 0.6 },
];

export async function shrinkPhoto(file: File): Promise<Photo> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    for (const { longest, quality } of SIZES) {
      const scale = Math.min(1, longest / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext("2d");
      if (!context) break;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob && blob.size <= MAX_PHOTO_BYTES) {
        return { id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob) };
      }
    }
  } finally {
    image.close();
  }
  throw new Error("사진을 줄이지 못함");
}
