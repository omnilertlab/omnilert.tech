export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-6xl animate-pulse px-6 py-24" aria-busy="true" aria-live="polite">
      <div className="h-3 w-32 rounded bg-line" />
      <div className="mt-6 h-12 w-3/4 rounded bg-line" />
      <div className="mt-4 h-6 w-2/3 rounded bg-line" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
