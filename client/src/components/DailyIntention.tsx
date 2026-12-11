import { hash, intentions } from "../logic";
export function DailyIntention({
  date,
  label,
}: {
  date: string;
  label: string;
}) {
  return (
    <section className="tile intention">
      <p className="eyebrow">Настрой дня · {label}</p>
      <span className="quote-mark" aria-hidden="true">
        “
      </span>
      <h2>{intentions[hash(date) % intentions.length]}</h2>
      <p className="disclaimer">Развлекательный контент, не научный прогноз.</p>
    </section>
  );
}
