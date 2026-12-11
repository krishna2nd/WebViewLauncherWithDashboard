/** Deterministic inline SVG icons for the desktop mock (no network, no files). */
const PALETTE = ['#7C5CFF', '#38E1B0', '#FFA24C', '#FF6B8A', '#4CC9F0', '#F4D35E', '#B388FF', '#57D68D'];

function initials(label: string): string {
  return label
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function colorFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const index = hash % PALETTE.length;
  return PALETTE[index] ?? PALETTE[0]!;
}

export function mockIcon(label: string): string {
  const bg = colorFor(label);
  const text = initials(label);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}" stop-opacity="0.95"/><stop offset="1" stop-color="${bg}" stop-opacity="0.55"/></linearGradient></defs><rect width="96" height="96" rx="24" fill="url(#g)"/><text x="48" y="59" font-family="system-ui,-apple-system,sans-serif" font-size="34" font-weight="650" fill="#0b1020" text-anchor="middle">${text}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
