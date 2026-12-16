type Illustration = 'spaces' | 'tasks' | 'people' | 'work' | 'drives' | 'documents' | 'comments';

export function EmptyState({
  title,
  description,
  illustration,
  src,
  showIllustration = true,
  className = '',
}: {
  title: string;
  description: string;
  illustration?: Illustration;
  src?: string;
  showIllustration?: boolean;
  className?: string;
}) {
  const variant = showIllustration ? 'illustrated' : 'text-only';
  return (
    <div className={`tasks-empty-state tasks-empty-state--${variant} ${className}`} role="status">
      {showIllustration ? (
        src ? (
          <img
            className="tasks-empty-state__illustration"
            src={src}
            alt=""
            width={720}
            height={540}
            draggable={false}
          />
        ) : (
          <span
            className={`tasks-empty-state__illustration tasks-empty-state__illustration--${illustration || 'tasks'}`}
            aria-hidden="true"
          />
        )
      ) : null}
      <div className="tasks-empty-state__copy">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </div>
  );
}
