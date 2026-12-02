import { assetUrl, hueOf, initials } from "@/lib/content";

type MediaField = { image?: { url?: string } | null; alt?: string } | null | undefined;

/** The CMS image when there is one; otherwise a stable gradient with initials (the run uploads no images yet). */
export function Media({ media, title, wide = false }: { media?: MediaField; title: string; wide?: boolean }) {
  const url = assetUrl(media?.image);
  if (url) return <img className={`media${wide ? " wide" : ""}`} src={url} alt={media?.alt ?? title} />;
  const h = hueOf(title);
  return (
    <div className={`ph${wide ? " wide" : ""}`} role="img" aria-label={media?.alt ?? title}
      style={{ background: `linear-gradient(${120 + (h % 90)}deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 55%, var(--ink)) 100%)`, filter: `hue-rotate(${(h % 40) - 20}deg)` }}>
      {initials(title)}
    </div>
  );
}
