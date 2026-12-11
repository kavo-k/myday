import { useState } from "react";
import { Cpu, Gamepad2, FlaskConical, Globe2 } from "lucide-react";
import type { Category } from "../api";
const icons = {
  technology: Cpu,
  games: Gamepad2,
  science: FlaskConical,
  world: Globe2,
};
export function NewsThumbnail({
  src,
  category,
}: {
  src?: string;
  category: Category;
}) {
  const [failed, setFailed] = useState<string>();
  const [loaded, setLoaded] = useState<string>();
  const Icon = icons[category];
  return (
    <div className={`news-thumbnail thumb-${category}`} aria-hidden="true">
      <Icon size={28} />
      {src && failed !== src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={loaded === src ? "is-loaded" : ""}
          onLoad={() => setLoaded(src)}
          onError={() => setFailed(src)}
        />
      )}
    </div>
  );
}
