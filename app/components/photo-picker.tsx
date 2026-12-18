"use client";

import Image from "next/image";
import { useState } from "react";
import type { ChangeEvent } from "react";
import { MAX_PHOTOS, shrinkPhoto } from "@/lib/photos";
import type { Photo } from "@/lib/photos";

export function PhotoPicker({
  photos,
  onChange,
}: {
  photos: Photo[];
  onChange: (photos: Photo[]) => void;
}) {
  const [notice, setNotice] = useState("");
  const [isOpening, setIsOpening] = useState(false);
  const isFull = photos.length >= MAX_PHOTOS;

  async function add(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = [...(input.files ?? [])];
    input.value = "";
    if (files.length === 0) return;
    const room = MAX_PHOTOS - photos.length;
    setNotice("");
    setIsOpening(true);
    const opened = await Promise.allSettled(files.slice(0, room).map(shrinkPhoto));
    setIsOpening(false);
    const added = opened.flatMap((each) => (each.status === "fulfilled" ? [each.value] : []));
    if (added.length > 0) onChange([...photos, ...added]);
    if (added.length < opened.length) {
      setNotice("열지 못한 사진이 있어요. 사진을 화면 캡처해서 다시 올려 주세요.");
    } else if (files.length > room) {
      setNotice(`사진은 ${MAX_PHOTOS}장까지만 올릴 수 있어요.`);
    }
  }

  return (
    <div className="mt-5">
      <p className="font-bold">고객이 보낸 사진</p>
      <p id="photo-help" className="text-base text-soft">
        {MAX_PHOTOS}장까지 올릴 수 있어요. 연락처·주소가 보이면 가려 주세요.
      </p>

      {photos.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-3">
          {photos.map((photo, index) => (
            <li key={photo.id} className="w-24 text-center text-base">
              <Image
                src={photo.url}
                alt={`올린 사진 ${index + 1}`}
                width={96}
                height={96}
                unoptimized
                className="size-24 rounded-lg border border-line object-cover"
              />
              사진 {index + 1}
              <button
                type="button"
                onClick={() => onChange(photos.filter(({ id }) => id !== photo.id))}
                aria-label={`사진 ${index + 1} 빼기`}
                className="block min-h-11 w-full cursor-pointer text-warn underline underline-offset-4"
              >
                빼기
              </button>
            </li>
          ))}
        </ul>
      )}

      {!isFull && (
        <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-leaf px-4 font-medium text-leaf hover:bg-leaf-pale has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-leaf">
          {isOpening ? "사진을 여는 중이에요" : "사진 올리기"}
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={isOpening}
            aria-describedby="photo-help"
            onChange={add}
            className="sr-only"
          />
        </label>
      )}
      <p role="alert" className="mt-2 font-medium text-warn empty:hidden">
        {notice}
      </p>
    </div>
  );
}
