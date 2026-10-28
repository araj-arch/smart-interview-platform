export function Spinner({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <div
      className={`inline-block animate-spin rounded-full border-4 border-brand-200 border-t-brand-600 ${className}`}
      role="status"
      aria-label="Loading"
    />
  );
}

export function PageLoader() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner className="h-12 w-12" />
    </div>
  );
}
