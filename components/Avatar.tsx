import { initials } from "@/lib/utils";

const PALETTE = ["#22c55e", "#3b82f6", "#f59e0b", "#ec4899", "#8b5cf6", "#14b8a6", "#ef4444"];

function hueFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

export default function Avatar({
  name,
  url,
  size = 40,
  ring,
}: {
  name: string;
  url?: string | null;
  size?: number;
  /** a team colour to wear, drawn as a ring around the face */
  ring?: string | null;
}) {
  // the palette runs to both ends - a white shirt and a black one - so the
  // ring carries a faint outer edge of its own, or half of it would vanish
  // into the card behind it
  const ringStyle = ring
    ? { boxShadow: `0 0 0 2px ${ring}, 0 0 0 3px rgba(255,255,255,.28)` }
    : undefined;

  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={url}
        alt={name}
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size, ...ringStyle }}
      />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-bold text-ink-950"
      style={{
        width: size,
        height: size,
        background: hueFor(name),
        fontSize: size * 0.38,
        ...ringStyle,
      }}
    >
      {initials(name)}
    </span>
  );
}
