'use client';

import { useState } from 'react';
import Image from 'next/image';
import type { ProductGalleryImage } from '@/data/storefront-catalog';
import { cn } from '@/lib/utils';

export function ProductImageGallery({
  images,
  productName,
}: {
  images: ProductGalleryImage[];
  productName: string;
}) {
  const initialIndex = Math.max(
    0,
    images.findIndex((img) => img.isPrimary),
  );
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const activeImage = images[selectedIndex] ?? images[0];

  if (!activeImage) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-border bg-card">
        <Image
          src={activeImage.url}
          alt={activeImage.alt || productName}
          fill
          priority
          sizes="(max-width: 1024px) 100vw, 45vw"
          unoptimized={activeImage.url.startsWith('http')}
          className="object-cover"
        />
      </div>

      {images.length > 1 && (
        <div
          className="flex gap-3 overflow-x-auto pb-1"
          role="tablist"
          aria-label={`${productName} gallery thumbnails`}
        >
          {images.map((image, index) => {
            const isSelected = index === selectedIndex;
            return (
              <button
                key={image.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`View image ${index + 1}: ${image.alt}`}
                onClick={() => setSelectedIndex(index)}
                className={cn(
                  'relative size-20 shrink-0 overflow-hidden rounded-lg border-2 bg-card transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  isSelected
                    ? 'border-primary ring-2 ring-primary/20'
                    : 'border-border opacity-75 hover:opacity-100',
                )}
              >
                <Image
                  src={image.url}
                  alt={image.alt}
                  fill
                  sizes="80px"
                  unoptimized={image.url.startsWith('http')}
                  className="object-cover"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
