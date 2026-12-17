export function FileName({ name }: { name: string }) {
  const dot = name.lastIndexOf('.');
  const split = dot > 0 && dot < name.length - 1 ? dot : name.length;
  return (
    <span className="app-file-name" title={name}>
      <span className="app-file-name__stem">{name.slice(0, split)}</span>
      {split < name.length ? (
        <span className="app-file-name__extension">{name.slice(split)}</span>
      ) : null}
    </span>
  );
}
