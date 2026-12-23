export function SiteFooter() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-page flex-col gap-2 px-4 py-8 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          Built with the{' '}
          <a
            href="https://www.npmjs.com/package/vibe-message"
            className="font-medium text-ink-soft underline decoration-line-strong underline-offset-2 hover:text-ink"
          >
            vibe-message
          </a>{' '}
          SDK and the service worker from <code className="font-mono">npx vibe-message init</code>.
        </p>
        <p>Messages you send here are real pushes through your app.</p>
      </div>
    </footer>
  );
}
