import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import {
  cloudinaryPreviewUrl,
  fileToOptimizedImageDataUrl,
  uploadImage
} from '../_shared/recordHelpers';
import { extractClipboardImageFiles } from './helpers';
import type { NghiemThuImage } from './types';

type Props = {
  images: NghiemThuImage[];
  onChange: (images: NghiemThuImage[]) => void;
  disabled?: boolean;
};

const MAX_BYTES = 12 * 1024 * 1024;

export function ImagePasteField({ images, onChange, disabled }: Props) {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState('');
  const [isFocused, setIsFocused] = useState(false);
  const zoneRef = useRef<HTMLDivElement>(null);

  const uploadFiles = async (files: File[]) => {
    if (!files.length || disabled) return;
    if (files.some(file => !file.type.startsWith('image/'))) {
      setError('Chỉ nhận file ảnh.');
      return;
    }
    if (files.some(file => file.size > MAX_BYTES)) {
      setError('Mỗi ảnh không được vượt quá 12 MB.');
      return;
    }
    setIsUploading(true);
    setError('');
    try {
      const uploaded: NghiemThuImage[] = [];
      for (const file of files) {
        const dataUrl = await fileToOptimizedImageDataUrl(file, { maxEdge: 1800, quality: 0.8 });
        const result = await uploadImage(dataUrl, 'nghiem_thu_cong_viec');
        if (result.imageUrl) {
          uploaded.push({ url: result.imageUrl, public_id: result.imagePublicId });
        }
      }
      if (uploaded.length) onChange([...images, ...uploaded]);
    } catch (uploadError: any) {
      setError(uploadError?.message || 'Không thể tải ảnh lên.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-2">
      <div
        ref={zoneRef}
        tabIndex={0}
        role="group"
        aria-label="Vùng dán ảnh minh họa"
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onPaste={event => {
          const files = extractClipboardImageFiles(event.clipboardData);
          if (!files.length) return;
          event.preventDefault();
          void uploadFiles(files);
        }}
        className={`rounded-xl border border-dashed p-3 outline-none transition ${
          isFocused ? 'border-sky-400 bg-sky-50 ring-2 ring-sky-100' : 'border-zinc-300 bg-zinc-50'
        }`}
      >
        <p className="text-xs font-bold text-zinc-600">
          Bấm vào đây rồi Ctrl+V để dán nhiều ảnh liên tiếp từ clipboard. Có thể chọn file.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {images.map((image, index) => (
            <div key={`${image.url}-${index}`} className="relative overflow-hidden rounded-xl border border-zinc-200 bg-white">
              <img
                src={cloudinaryPreviewUrl(image.url, 320)}
                alt={`Ảnh minh họa ${index + 1}`}
                className="aspect-[4/3] w-full object-cover"
              />
              <button
                type="button"
                disabled={disabled || isUploading}
                onClick={() => onChange(images.filter((_, itemIndex) => itemIndex !== index))}
                className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-rose-600 text-white shadow disabled:opacity-50"
                aria-label={`Xóa ảnh ${index + 1}`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <label className="flex aspect-[4/3] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-sky-300 bg-white text-sky-700 hover:bg-sky-50">
            {isUploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
            <span className="mt-1.5 text-[10px] font-black">{isUploading ? 'Đang tải…' : 'Chọn ảnh'}</span>
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={disabled || isUploading}
              className="sr-only"
              onChange={event => {
                const files = Array.from(event.target.files || []) as File[];
                event.target.value = '';
                void uploadFiles(files);
              }}
            />
          </label>
        </div>
      </div>
      {error ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-bold text-rose-700">
          {error}
        </p>
      ) : (
        <p className="text-[11px] text-zinc-500">{images.length} ảnh đã gắn · lưu URL Cloudinary, không lưu base64.</p>
      )}
    </div>
  );
}
