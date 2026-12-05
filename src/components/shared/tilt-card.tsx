'use client';

import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface TiltCardProps {
  children: ReactNode;
  className?: string;
}

/**
 * Interactive 3D perspective card frame matching Stitch's `.card-3d` tilt behavior,
 * respecting `prefers-reduced-motion: reduce`.
 */
export function TiltCard({ children, className }: TiltCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [transformStyle, setTransformStyle] = useState<string>('');

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTransformStyle(
      `perspective(1000px) rotateX(${(-y * 6.5).toFixed(2)}deg) rotateY(${(x * 6.5).toFixed(2)}deg) translateY(-5px)`,
    );
  }

  function handleMouseLeave() {
    setTransformStyle('');
  }

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={transformStyle ? { transform: transformStyle } : undefined}
      className={cn('card-3d', className)}
    >
      {children}
    </div>
  );
}
