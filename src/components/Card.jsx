// src/components/Card.jsx
// A titled panel below the horizon.

export default function Card({ id, title, icon: Icon, children, className = '' }) {
  const headingId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={headingId} className={`rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5 ${className}`}>
      <h2 id={headingId} className="flex items-center gap-2 text-lg font-bold text-ink">
        {Icon && <Icon className="shrink-0 text-accent" />}
        {title}
      </h2>
      {children}
    </section>
  );
}
