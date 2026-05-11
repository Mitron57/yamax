import { useMemo } from "react";

type AvatarProps = {
  seed: string | number;
  name?: string | null;
  url?: string | null;
  size?: number;
  rounded?: boolean;
  className?: string;
  style?: React.CSSProperties;
};

const PALETTE: Array<[string, string]> = [
  ["#2563eb", "#ffffff"],
  ["#7c3aed", "#ffffff"],
  ["#db2777", "#ffffff"],
  ["#dc2626", "#ffffff"],
  ["#ea580c", "#ffffff"],
  ["#ca8a04", "#1f2937"],
  ["#16a34a", "#ffffff"],
  ["#0891b2", "#ffffff"],
  ["#0d9488", "#ffffff"],
  ["#475569", "#ffffff"],
];

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function initials(name?: string | null, seed?: string | number): string {
  const raw = (name && name.trim()) || (seed != null ? String(seed) : "?");
  if (!raw) return "?";
  const parts = raw
    .split(/\s+/)
    .filter((s) => s.length > 0)
    .slice(0, 2);
  if (parts.length === 0) return raw.slice(0, 1).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

/**
 * Deterministic colored circle with initials. Falls back to <img> when `url` is provided.
 */
export function Avatar({
  seed,
  name,
  url,
  size = 40,
  rounded = true,
  className,
  style,
}: AvatarProps) {
  const text = useMemo(() => initials(name, seed), [name, seed]);
  const [bg, fg] = useMemo(() => {
    const idx = hashSeed(String(seed) + (name ?? "")) % PALETTE.length;
    return PALETTE[idx];
  }, [seed, name]);

  if (url) {
    return (
      <img
        src={url}
        alt={String(name ?? seed)}
        width={size}
        height={size}
        className={className}
        style={{
          borderRadius: rounded ? "50%" : 8,
          objectFit: "cover",
          display: "block",
          flexShrink: 0,
          ...style,
        }}
      />
    );
  }

  const fontSize = Math.round(size * 0.42);
  return (
    <span
      className={className}
      aria-label={String(name ?? seed)}
      style={{
        width: size,
        height: size,
        borderRadius: rounded ? "50%" : 8,
        background: bg,
        color: fg,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        fontWeight: 600,
        fontSize,
        letterSpacing: 0.4,
        flexShrink: 0,
        userSelect: "none",
        ...style,
      }}
    >
      {text}
    </span>
  );
}

export function getAvatarSeed(user: { id: number | string; username?: string | null }): string {
  return `${user.id}:${user.username ?? ""}`;
}
