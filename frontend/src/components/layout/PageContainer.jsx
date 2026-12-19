export function PageHeader({ title, description, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
      <div><h1 className="page-title">{title}</h1>{description && <p className="text-ink-muted mt-0.5">{description}</p>}</div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
export default function PageContainer({ children }) { return <div className="max-w-[1400px] mx-auto w-full">{children}</div>; }
