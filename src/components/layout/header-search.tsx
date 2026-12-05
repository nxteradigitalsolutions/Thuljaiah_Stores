'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { formatInrFromPaise } from '@/lib/money';
import type { SearchSuggestionItem } from '@/modules/catalogue/types';
import { cn } from '@/lib/utils';

export function HeaderSearch({
  className,
  suggestions = [],
  onSelect,
}: {
  className?: string;
  suggestions?: SearchSuggestionItem[];
  onSelect?: () => void;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);

  const trimmed = query.trim();

  const matches = useMemo(() => {
    if (trimmed.length < 2) return [];
    const needle = trimmed.toLowerCase();
    return suggestions
      .filter(
        (item) =>
          item.name.toLowerCase().includes(needle) ||
          item.categoryName.toLowerCase().includes(needle),
      )
      .slice(0, 5);
  }, [suggestions, trimmed]);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setIsOpen(false);
    onSelect?.();
    router.push(
      trimmed ? `/products?q=${encodeURIComponent(trimmed)}` : '/products',
    );
  }

  function handleClear() {
    setQuery('');
    setIsOpen(false);
  }

  const showDropdown = isOpen && trimmed.length >= 2;

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <form
        onSubmit={handleSubmit}
        role="search"
        aria-label="Search store products"
      >
        <div className="relative w-full">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onFocus={() => setIsOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsOpen(false);
              }
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            placeholder="Search camphor, pulses, churnas..."
            aria-label="Search products"
            aria-expanded={showDropdown}
            aria-controls="header-search-suggestions"
            className="h-10 w-full rounded-full border-border bg-secondary pl-10 pr-9 focus:bg-card"
          />
          {query.length > 0 && (
            <button
              type="button"
              onClick={handleClear}
              aria-label="Clear search query"
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-indigo-tint hover:text-primary"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </form>

      {showDropdown && (
        <div
          id="header-search-suggestions"
          role="region"
          aria-label="Search suggestions"
          className="absolute top-full right-0 left-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-border bg-popover shadow-lg"
        >
          {matches.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              <p>No quick matches for &ldquo;{trimmed}&rdquo;.</p>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onSelect?.();
                  router.push(`/products?q=${encodeURIComponent(trimmed)}`);
                }}
                className="mt-1.5 font-medium text-primary hover:underline"
              >
                Search full catalogue →
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {matches.map((item) => (
                <li key={item.slug}>
                  <Link
                    href={`/products/${item.slug}`}
                    onClick={() => {
                      setIsOpen(false);
                      onSelect?.();
                    }}
                    className="flex items-center gap-3 px-3 py-2.5 text-sm transition-colors hover:bg-secondary/60"
                  >
                    <div className="relative size-10 shrink-0 overflow-hidden rounded-md bg-secondary/40">
                      <Image
                        src={item.imageUrl}
                        alt={item.name}
                        fill
                        sizes="40px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">
                        {item.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.categoryName}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-foreground tabular-nums">
                      {formatInrFromPaise(item.pricePaise)}
                    </span>
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href={`/products?q=${encodeURIComponent(trimmed)}`}
                  onClick={() => {
                    setIsOpen(false);
                    onSelect?.();
                  }}
                  className="flex items-center justify-between bg-secondary/35 px-3 py-2 text-xs font-medium text-primary hover:bg-secondary/60"
                >
                  <span>View all results for &ldquo;{trimmed}&rdquo;</span>
                  <ArrowRight className="size-3.5" />
                </Link>
              </li>
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
