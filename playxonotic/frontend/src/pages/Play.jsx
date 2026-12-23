import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Navigate } from 'react-router-dom';

const WASM_CODE_VER = '20261223d';
const DATA_CACHE_VER = '20261223b';
const DATA_CACHE_DB = 'playxonotic-asset-cache-v1';

function checkWebGL2Support() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return { ok: false, s3tc: false };
    const s3tc = !!gl.getExtension('WEBGL_compressed_texture_s3tc');
    return { ok: true, s3tc };
  } catch {
    return { ok: false, s3tc: false };
  }
}

function checkLocalAssetCache() {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(false);
      return;
    }
    try {
      const req = indexedDB.open(DATA_CACHE_DB, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('chunks')) db.createObjectStore('chunks');
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction('meta', 'readonly');
          const g = tx.objectStore('meta').get('current');
          g.onsuccess = () => {
            const m = g.result;
            db.close();
            resolve(!!(m && m.ver === DATA_CACHE_VER && m.complete));
          };
          g.onerror = () => { db.close(); resolve(false); };
        } catch {
          resolve(false);
        }
      };
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export default function Play() {
  const { user, token, loading, refreshUser } = useAuth();
  const [launched, setLaunched] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [highestEver, setHighestEver] = useState(0);
  const [statsLoading, setStatsLoading] = useState(true);
  const [isCached, setIsCached] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);
  const [glSupport] = useState(checkWebGL2Support);

  useEffect(() => {
    let active = true;
    checkLocalAssetCache().then((cached) => {
      if (active) setIsCached(cached);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const response = await fetch('/api/auth/stats', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (response.ok) {
          const data = await response.json();
          setHighestEver(data.highestEver || 0);
        }
      } catch (err) {
        console.error('Failed to fetch stats:', err);
      } finally {
        setStatsLoading(false);
      }
    };

    if (token) {
      fetchStats();
    }
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-16">
        <div className="w-8 h-8 rounded-full border-2 border-xon-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  const gameUrl = `/game/darkplaces-wasm.html?v=${WASM_CODE_VER}&token=${encodeURIComponent(token)}&name=${encodeURIComponent(user.username)}`;

  const handleLaunch = async () => {
    if (launching) return;
    setLaunching(true);

    // Open synchronously inside click gesture to avoid browser popup blockers
    const win = window.open(gameUrl, '_blank');
    if (!win) {
      window.location.href = gameUrl;
      return;
    }
    setLaunched(true);

    try {
      const response = await fetch('/api/auth/increment-games', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      if (response.ok) {
        const data = await response.json();
        if (data.highestEver > highestEver) {
          setHighestEver(data.highestEver);
        }
        if (refreshUser) {
          refreshUser();
        }
      }
    } catch (err) {
      console.error('Failed to increment games:', err);
    } finally {
      setLaunching(false);
    }
  };

  const handleClearCache = () => {
    if (clearingCache || typeof indexedDB === 'undefined') return;
    setClearingCache(true);
    try {
      const req = indexedDB.deleteDatabase(DATA_CACHE_DB);
      req.onsuccess = req.onerror = req.onblocked = () => {
        setIsCached(false);
        setClearingCache(false);
      };
    } catch {
      setClearingCache(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 pt-24 pb-12">
      <div className="max-w-lg w-full text-center space-y-4">
        <div className="bg-xon-card border border-xon-border rounded-2xl p-8 sm:p-10 shadow-2xl">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-xon-primary to-orange-600 flex items-center justify-center text-4xl font-bold text-white mx-auto mb-6 shadow-lg shadow-orange-500/25">
            X
          </div>

          <h1 className="text-3xl font-bold text-white mb-2">Ready to Play?</h1>
          <p className="text-xon-muted mb-3">
            Logged in as <span className="text-xon-accent font-medium">{user.username}</span>
          </p>

          {!glSupport.ok ? (
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 mb-6 text-left">
              <p className="text-red-400 text-xs leading-relaxed">
                WebGL2 is not detected in this browser. Enable hardware acceleration or try Chrome, Edge, or Firefox.
              </p>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-2 mb-7">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${
                isCached
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-xon-darker border-xon-border text-xon-muted'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${isCached ? 'bg-emerald-400' : 'bg-xon-primary'}`} />
                {isCached ? 'Game cached locally — instant launch' : 'First load downloads ~905 MB (auto-cached)'}
              </span>
            </div>
          )}

          <button
            onClick={handleLaunch}
            disabled={!glSupport.ok || launching}
            className="w-full sm:w-auto px-10 py-4 rounded-xl bg-gradient-to-r from-xon-primary to-orange-600 text-white text-xl font-bold hover:from-xon-primary-hover hover:to-orange-700 transition-all shadow-2xl shadow-orange-500/30 hover:shadow-orange-500/50 hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 cursor-pointer"
          >
            {launched ? 'Game Opened — Click to Relaunch' : 'Launch Xonotic'}
          </button>

          <div className="mt-8 grid grid-cols-2 gap-4 text-left">
            <div className="bg-xon-darker rounded-lg p-4 border border-xon-border">
              <p className="text-xs text-xon-muted uppercase tracking-wide mb-1">Games Played</p>
              <p className="text-xl font-bold text-white tabular-nums">{user.gamesPlayed || 0}</p>
            </div>
            <div className="bg-xon-darker rounded-lg p-4 border border-xon-border">
              <p className="text-xs text-xon-muted uppercase tracking-wide mb-1">Member Since</p>
              <p className="text-xl font-bold text-white">
                {new Date(user.createdAt).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 text-left">
            <div className="bg-xon-darker rounded-lg p-4 border border-xon-border">
              <p className="text-xs text-xon-muted uppercase tracking-wide mb-1">Highest Ever</p>
              <p className="text-xl font-bold text-xon-accent tabular-nums">
                {statsLoading ? '...' : highestEver}
              </p>
            </div>
            <div className="bg-xon-darker rounded-lg p-4 border border-xon-border">
              <p className="text-xs text-xon-muted uppercase tracking-wide mb-1">Graphics</p>
              <p className="text-sm font-semibold text-white mt-1">
                {glSupport.ok ? (glSupport.s3tc ? 'WebGL2 + S3TC' : 'WebGL2') : 'Unavailable'}
              </p>
            </div>
          </div>

          {isCached && (
            <div className="mt-5">
              <button
                type="button"
                onClick={handleClearCache}
                disabled={clearingCache}
                className="text-xs text-xon-muted hover:text-white underline transition-colors cursor-pointer"
              >
                {clearingCache ? 'Clearing local cache...' : 'Clear locally cached game data'}
              </button>
            </div>
          )}
        </div>

        {/* Quick controls */}
        <div className="bg-xon-card/60 border border-xon-border rounded-xl px-5 py-4 text-left">
          <p className="text-xs font-semibold uppercase tracking-wide text-xon-muted mb-2.5">Controls</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-xon-muted">
            <div><span className="text-white font-medium">WASD</span> Move</div>
            <div><span className="text-white font-medium">Mouse</span> Aim &amp; Fire</div>
            <div><span className="text-white font-medium">Space</span> Jump</div>
            <div><span className="text-white font-medium">1–9 / Scroll</span> Weapons</div>
            <div><span className="text-white font-medium">ESC</span> Pause / Menu</div>
            <div><span className="text-white font-medium">F11</span> Fullscreen</div>
          </div>
        </div>
      </div>
    </div>
  );
}
