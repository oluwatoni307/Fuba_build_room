// First thing a keyboard or screen-reader user reaches: jump past the menu straight to the page.
export function SkipLink() {
  return (
    <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:border focus:border-line focus:bg-surface focus:px-5 focus:py-3 focus:font-medium focus:text-ink focus:shadow-card">
      Skip to main content
    </a>
  );
}
