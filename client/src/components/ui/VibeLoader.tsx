import { useEffect, useState } from 'react';

const VIBE_ICONS = [
  {
    id: 'sunglasses',
    svg: (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M2 10h20" />
        <path d="M4 10c0 3.2 1.8 5 4 5s3.5-1.6 3.8-4.2" />
        <path d="M20 10c0 3.2-1.8 5-4 5s-3.5-1.6-3.8-4.2" />
        <path d="M11.2 10.8h1.6" />
        <path d="M5.8 11.8l1.2 1.2" opacity="0.6" />
        <path d="M14.8 11.8l1.2 1.2" opacity="0.6" />
      </svg>
    ),
  },
  {
    id: 'iced-coffee',
    svg: (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2l-1.5 5" />
        <path d="M7 9a5 5 0 0 1 10 0" />
        <path d="M6 9h12" />
        <path d="M7.5 9l1.2 12h6.6l1.2-12" />
        <circle cx="12" cy="14.5" r="1.6" />
      </svg>
    ),
  },
  {
    id: 'headphones',
    svg: (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 14v-3a9 9 0 0 1 18 0v3" />
        <path d="M3 15a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-3Z" />
        <path d="M16 15a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3Z" />
      </svg>
    ),
  },
  {
    id: 'sparkles',
    svg: (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9L12 3Z" />
        <path d="M19 15l.9 2.1 2.1.9-2.1.9L19 21l-.9-2.1-2.1-.9 2.1-.9L19 15Z" />
        <path d="M5 17l.6 1.4L7 19l-1.4.6L5 21l-.6-1.4L3 19l1.4-.6L5 17Z" />
      </svg>
    ),
  },
  {
    id: 'vinyl',
    svg: (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="2.5" />
        <path d="M12 6.5a5.5 5.5 0 0 1 5.5 5.5" opacity="0.6" />
        <path d="M6.5 12a5.5 5.5 0 0 0 5.5 5.5" opacity="0.6" />
      </svg>
    ),
  },
];

export function VibeLoader({ className = 'text-emerald-400' }: { className?: string }) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % VIBE_ICONS.length);
    }, 1700);
    return () => clearInterval(id);
  }, []);

  return (
    <div className={`relative w-14 h-14 mb-4 flex items-center justify-center animate-watery-float ${className}`}>
      {VIBE_ICONS.map((item, i) => {
        const active = i === index;
        return (
          <span
            key={item.id}
            aria-hidden={!active}
            className={`absolute inset-0 flex items-center justify-center transition-all duration-700 ease-in-out ${
              active
                ? 'opacity-100 scale-100 blur-0 rotate-0'
                : 'opacity-0 scale-75 blur-[4px] rotate-6 pointer-events-none'
            }`}
          >
            {item.svg}
          </span>
        );
      })}
    </div>
  );
}
