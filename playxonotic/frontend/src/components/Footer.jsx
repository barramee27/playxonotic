export default function Footer() {
  return (
    <footer className="border-t border-xon-border py-8 px-4 mt-auto">
      <div className="max-w-6xl mx-auto flex flex-col items-center gap-2">
        <p className="text-xon-muted text-sm">
          PlayXonotic &mdash; Powered by DarkPlaces Engine & WebAssembly
        </p>
        <p className="text-xon-muted text-sm">
          Created by Barramee Kottanawadee
        </p>
        <p className="text-xon-muted text-xs">
          <a
            href="https://xonotic.org"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-xon-primary transition-colors"
          >
            Xonotic.org
          </a>
        </p>
      </div>
    </footer>
  );
}
