export default function ReviewNotices({ notices }: { notices?: string[] }) {
  if (!notices?.length) return null;

  return (
    <section
      aria-label="Analysis coverage"
      className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
    >
      <ul className="list-disc space-y-1 pl-4">
        {notices.map((notice) => (
          <li key={notice}>{notice}</li>
        ))}
      </ul>
    </section>
  );
}
