import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

function FeatureCard({ title, description, icon }) {
  return (
    <div className="bg-xon-card border border-xon-border rounded-xl p-6 hover:border-xon-primary/50 transition-all group">
      <div className="w-11 h-11 rounded-lg bg-xon-primary/10 border border-xon-primary/20 text-xon-primary flex items-center justify-center mb-4 group-hover:bg-xon-primary/20 transition-colors">
        {icon}
      </div>
      <h3 className="text-lg font-semibold text-white mb-2 group-hover:text-xon-primary transition-colors">
        {title}
      </h3>
      <p className="text-xon-muted text-sm leading-relaxed">{description}</p>
    </div>
  );
}

export default function Home() {
  const { user } = useAuth();

  return (
    <div className="flex-1">
      {/* Hero */}
      <section className="relative pt-32 pb-20 px-4 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-xon-primary/5 via-transparent to-transparent" />
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-xon-primary/10 rounded-full blur-[128px] pointer-events-none" />

        <div className="relative max-w-4xl mx-auto text-center">
          <div className="inline-block px-4 py-1.5 rounded-full bg-xon-primary/10 border border-xon-primary/20 text-xon-primary text-sm font-medium mb-6">
            Free-to-play Arena Shooter &middot; WebAssembly + WebGL2
          </div>

          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-extrabold text-white mb-6 leading-tight tracking-tight">
            Play{' '}
            <span className="bg-gradient-to-r from-xon-primary to-orange-400 bg-clip-text text-transparent">
              Xonotic
            </span>
            <br />
            In Your Browser
          </h1>

          <p className="text-lg sm:text-xl text-xon-muted max-w-2xl mx-auto mb-10 leading-relaxed">
            The legendary open-source arena shooter running natively in your browser via WebAssembly &amp; WebGL2.
            No installs. Auto-cached after first load for instant future launches.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            {user ? (
              <Link
                to="/play"
                className="px-8 py-4 rounded-xl bg-gradient-to-r from-xon-primary to-orange-600 text-white text-lg font-bold hover:from-xon-primary-hover hover:to-orange-700 transition-all shadow-2xl shadow-orange-500/30 hover:shadow-orange-500/50 hover:scale-105"
              >
                Launch Game
              </Link>
            ) : (
              <>
                <Link
                  to="/signup"
                  className="px-8 py-4 rounded-xl bg-gradient-to-r from-xon-primary to-orange-600 text-white text-lg font-bold hover:from-xon-primary-hover hover:to-orange-700 transition-all shadow-2xl shadow-orange-500/30 hover:shadow-orange-500/50 hover:scale-105"
                >
                  Create Account
                </Link>
                <Link
                  to="/login"
                  className="px-8 py-4 rounded-xl border border-xon-border text-white text-lg font-semibold hover:bg-xon-card hover:border-xon-muted transition-all"
                >
                  Log In
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20 px-4">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-white text-center mb-12">
            Why Play on <span className="text-xon-primary">PlayXonotic</span>?
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <FeatureCard
              icon={
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              }
              title="Zero Install, Auto-Cached"
              description="Jump straight in from Chrome, Firefox, or Edge. Game data caches locally in your browser so repeat launches load in seconds."
            />
            <FeatureCard
              icon={
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              }
              title="Native WebGL2 & SIMD"
              description="Powered by the DarkPlaces engine compiled with WebAssembly SIMD, hardware S3TC textures, live warpzone portals, and full Ogg audio."
            />
            <FeatureCard
              icon={
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" />
                </svg>
              }
              title="Cloud Saves"
              description="Your keybinds, sensitivity, and config sync automatically to your account so your setup follows you anywhere."
            />
            <FeatureCard
              icon={
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                </svg>
              }
              title="Full Arsenal & Maps"
              description="Play the complete Xonotic 0.8.6 experience with 30+ official maps, all weapons, mutators, and single-player campaign."
            />
            <FeatureCard
              icon={
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9" />
                </svg>
              }
              title="Bots & Multiplayer"
              description="Sharpen your movement against smart AI bots or connect via low-latency WebSocket multiplayer."
            />
            <FeatureCard
              icon={
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              }
              title="100% Free & Open Source"
              description="Xonotic is GPL open-source and completely free. No pay-to-win, no lootboxes, no ads."
            />
          </div>
        </div>
      </section>
    </div>
  );
}
