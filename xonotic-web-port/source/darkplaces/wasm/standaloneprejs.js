let currentcmd = [0, 0, 0];
let currentfile = "";
const sleep = ms => new Promise(r => setTimeout(r, ms));

var _urlParms = null;
try {
	_urlParms = new URLSearchParams(window.location.search);
} catch (e) {}
var _isDebug = !!(_urlParms && _urlParms.get("debug"));

Module['print'] = _isDebug ? function (text) { console.log(text); } : function () {};
Module['printErr'] = function (text) { console.error(text); };

// Determine WebSocket proxy URL from current page location
var wsProxyUrl = "";
try {
	var loc = window.location;
	var wsProtocol = loc.protocol === "https:" ? "wss:" : "ws:";
	wsProxyUrl = wsProtocol + "//" + loc.host + "/ws/";
} catch (e) {}

// Set arguments SYNCHRONOUSLY before Module initialization copies them.
// vid_vsync 1 + cl_maxfps 0 runs Emscripten natively on requestAnimationFrame
// for smooth frame pacing at the display's native refresh rate (60/120/144/240Hz).
var xonotic_args = [
	"-xonotic", "-basedir", "/xonotic",
	"+r_texture_dds_swdecode", "1",
	"+gl_texturecompression", "1",
	"+gl_picmip", "0",
	"+gl_texture_anisotropy", "8",
	"+cl_netfps", "60",
	"+rate", "100000",
	"+vid_sRGB", "0",
	"+vid_fullscreen", "0",
	"+vid_desktopfullscreen", "0",
	/* Must be on so sys_wasm.c em_on_resize() updates vid_width/vid_height on browser resize. */
	"+vid_resizable", "1",
	"+r_glsl_deluxemapping", "1",
	"+r_hdr_scenebrightness", "1",
	"+r_ambient", "0",
	"+r_viewfbo", "0",
	"+r_water", "1",
	"+r_water_resolutionmultiplier", "0.5",
	"+vid_vsync", "1",
	"+cl_maxfps", "0",
	"+cl_particles_quality", "0.75",
	"+m_yaw", "0.05",
	"+m_pitch", "0.05",
	"+g_weapondamagefactor", "0.7",
	"+g_balance_health_regen", "0.15",
	"+g_balance_pause_health_regen", "2",
	"+g_ctf_flagcarrier_damagefactor", "2",
	"+g_ctf_flagcarrier_forcefactor", "2",
	"+sv_public", "0",
	"+sv_master1", "",
	"+sv_master2", "",
	"+sv_master3", "",
	"+sv_master4", ""
];
if (wsProxyUrl) {
	xonotic_args.push("+em_wss", wsProxyUrl, "binary");
}
/* Match initial video size to the browser viewport so the GL drawable is not 0×0 or stale. */
function getLaunchViewportSize() {
	var viewport = window.visualViewport;
	var w = Math.floor((viewport && viewport.width) || window.innerWidth || document.documentElement.clientWidth || 1280);
	var h = Math.floor((viewport && viewport.height) || window.innerHeight || document.documentElement.clientHeight || 720);
	return {
		w: Math.max(640, w),
		h: Math.max(480, h)
	};
}
(function () {
	var size = getLaunchViewportSize();
	xonotic_args.push("+vid_width", String(size.w), "+vid_height", String(size.h));
})();
try {
	var argsParam = _urlParms && _urlParms.get("args");
	if (argsParam) {
		xonotic_args = xonotic_args.concat(argsParam.trim().split(/\s+/).filter(Boolean));
	}
	var nameParam = _urlParms && _urlParms.get("name");
	if (nameParam) {
		xonotic_args.push("+name", nameParam);
	}
} catch (e) {}
// Extract auth token for cloud save API
var _cloudToken = null;
try { _cloudToken = _urlParms ? _urlParms.get("token") : null; } catch (e) {}

/**
 * Bases for streaming pk3/d0pk files (HTTP GET) if not embedded in darkplaces-wasm.data.
 */
function computeGameAssetBases() {
	var bases = [];
	try {
		var q = _urlParms && _urlParms.get("gameBase");
		if (q) {
			var u = q.trim();
			if (!/^https?:\/\//i.test(u))
				u = new URL(u, window.location.href).href;
			u = u.replace(/\/?$/, "/");
			bases.push(u);
		}
	} catch (e) {}
	try {
		if (typeof window.XONOTIC_GAME_BASE === "string" && window.XONOTIC_GAME_BASE.length)
			bases.push(window.XONOTIC_GAME_BASE.replace(/\/?$/, "/"));
	} catch (e) {}
	try {
		bases.push(new URL("/game/", window.location.href).href);
	} catch (e) {
		bases.push("/game/");
	}
	var host = "";
	try {
		host = window.location.hostname || "";
	} catch (e) {}
	if (host === "localhost" || host === "127.0.0.1")
		bases.push("https://playxonotic.com/game/");
	var seen = {};
	var out = [];
	for (var i = 0; i < bases.length; i++) {
		var b = bases[i];
		if (b && !seen[b]) {
			seen[b] = true;
			out.push(b);
		}
	}
	return out;
}
window._xonoticAssetBases = computeGameAssetBases();

Module['arguments'] = xonotic_args;
if (_isDebug) {
	console.log("Xonotic launch arguments:", xonotic_args);
	console.log("Game asset bases (pk3/d0pk):", window._xonoticAssetBases);
}

// ---------------------------------------------------------------------------
// Local IDBFS & Cloud Save: restore on load, reliably persist on hide/exit
// ---------------------------------------------------------------------------
var SAVE_FILES = [
	'/home/web_user/.xonotic/data/config.cfg',
	'/home/web_user/.xonotic/data/onslaught.dat'
];
var _lastUploadedSave = null;
var _idbfsSyncInFlight = false;

function uint8ToBinaryString(u8) {
	var CHUNK = 8192;
	var parts = [];
	for (var i = 0; i < u8.length; i += CHUNK) {
		parts.push(String.fromCharCode.apply(null, u8.subarray(i, Math.min(i + CHUNK, u8.length))));
	}
	return parts.join('');
}

function syncLocalIdbfs() {
	if (_idbfsSyncInFlight || typeof FS === "undefined" || typeof FS.syncfs !== "function") return;
	_idbfsSyncInFlight = true;
	try {
		FS.syncfs(false, function (err) {
			_idbfsSyncInFlight = false;
			if (err && _isDebug) console.warn("IDBFS sync warning:", err);
		});
	} catch (e) {
		_idbfsSyncInFlight = false;
	}
}

function cloudSaveGetApiBase() {
	try { return window.location.origin; } catch (e) { return ''; }
}

var GFX_MIGRATION_MARKER = '/home/web_user/.xonotic/data/.gfx_migrated_20261223d';
var LEGACY_GFX_CVARS = {
	r_ambient: true,
	vid_sRGB: true,
	r_viewfbo: true,
	gl_picmip: true,
	v_gamma: true,
	r_motionblur: true,
	r_coronas_occlusionquery: true
};

// One-time cleanup of poisoned graphics cvars saved by older broken WASM builds
// (preserves all keybinds, player name, sensitivity, HUD, and gameplay settings).
function migrateLegacyGraphicsConfig() {
	try {
		if (fileExistsInFS(GFX_MIGRATION_MARKER)) return;
		var cfgPath = '/home/web_user/.xonotic/data/config.cfg';
		if (fileExistsInFS(cfgPath)) {
			var raw = FS.readFile(cfgPath, { encoding: 'utf8' });
			var lines = raw.split(/\r?\n/);
			var out = [];
			var changed = false;
			for (var i = 0; i < lines.length; i++) {
				var m = lines[i].match(/^\s*"?([A-Za-z0-9_]+)"?\s+/);
				if (m && LEGACY_GFX_CVARS[m[1]]) {
					changed = true;
					continue;
				}
				out.push(lines[i]);
			}
			if (changed) {
				FS.writeFile(cfgPath, out.join('\n'));
				_lastUploadedSave = null; // allow cleaned config to sync back to cloud
				if (_isDebug) console.log('Migrated legacy graphics cvars in config.cfg');
			}
		}
		FS.writeFile(GFX_MIGRATION_MARKER, '1');
		syncLocalIdbfs();
	} catch (e) {
		if (_isDebug) console.warn('Legacy config migration skipped:', e);
	}
}

function cloudSaveRestore(depName) {
	if (!_cloudToken) {
		migrateLegacyGraphicsConfig();
		return;
	}
	Module.addRunDependency(depName);
	fetch(cloudSaveGetApiBase() + '/api/save', {
		method: 'GET',
		headers: { 'Authorization': 'Bearer ' + _cloudToken }
	}).then(function (res) {
		if (!res.ok) return null;
		return res.json();
	}).then(function (resp) {
		if (resp && resp.configData) {
			try {
				_lastUploadedSave = resp.configData;
				var raw = atob(resp.configData);
				var json = JSON.parse(raw);
				for (var fname in json) {
					if (Object.prototype.hasOwnProperty.call(json, fname)) {
						try {
							var parts = fname.split('/');
							for (var d = 1; d < parts.length; d++) {
								var dir = parts.slice(0, d).join('/');
								if (dir) { try { FS.mkdir(dir); } catch (ignore) {} }
							}
							var s = json[fname];
							var bytes = new Uint8Array(s.length);
							for (var b = 0; b < s.length; b++) bytes[b] = s.charCodeAt(b);
							FS.writeFile(fname, bytes);
						} catch (writeErr) { console.warn('Cloud save: skip ' + fname, writeErr); }
					}
				}
				if (_isDebug) console.log('Cloud save restored.');
			} catch (parseErr) { console.warn('Cloud save parse error:', parseErr); }
		}
	}).catch(function () {
		if (_isDebug) console.warn('Cloud save fetch failed (network).');
	}).finally(function () {
		migrateLegacyGraphicsConfig();
		Module.removeRunDependency(depName);
	});
}

function cloudSaveUpload(isUnloading) {
	syncLocalIdbfs();
	if (!_cloudToken || typeof FS === "undefined") return;
	var payload = {};
	var hasData = false;
	for (var i = 0; i < SAVE_FILES.length; i++) {
		try {
			var data = FS.readFile(SAVE_FILES[i]);
			payload[SAVE_FILES[i]] = uint8ToBinaryString(data);
			hasData = true;
		} catch (e) { /* file not found, skip */ }
	}
	if (!hasData) return;

	var encoded = btoa(JSON.stringify(payload));
	if (encoded === _lastUploadedSave) return;
	_lastUploadedSave = encoded;

	var body = JSON.stringify({ configData: encoded });
	try {
		fetch(cloudSaveGetApiBase() + '/api/save', {
			method: 'POST',
			headers: {
				'Authorization': 'Bearer ' + _cloudToken,
				'Content-Type': 'application/json'
			},
			body: body,
			keepalive: !!isUnloading
		}).catch(function () {
			_lastUploadedSave = null;
		});
	} catch (e) {
		_lastUploadedSave = null;
	}
}

// Auto-save every 3 minutes once the engine is running
var _cloudSaveInterval = null;
function startCloudAutoSave() {
	if (_cloudSaveInterval) return;
	_cloudSaveInterval = setInterval(function () { cloudSaveUpload(false); }, 3 * 60 * 1000);
}

// Save reliably on tab close / pagehide / visibility change
try {
	window.addEventListener('pagehide', function () { cloudSaveUpload(true); });
	window.addEventListener('beforeunload', function () { cloudSaveUpload(true); });
	document.addEventListener('visibilitychange', function () {
		if (document.visibilityState === 'hidden') cloudSaveUpload(true);
	});
} catch (e) {}

// ---------------------------------------------------------------------------
// Fallback streaming pk3 loader (only runs for files NOT embedded in .data)
// ---------------------------------------------------------------------------
var pk3Files = [
	{ relpath: 'data/font-unifont-20230620.pk3',  path: '/xonotic/data/font-unifont-20230620.pk3',  label: 'Unicode Font', sizeMB: 3 },
	{ relpath: 'data/font-xolonium-20230620.pk3',  path: '/xonotic/data/font-xolonium-20230620.pk3',  label: 'UI Font', sizeMB: 1 },
	{ relpath: 'data/xonotic-20230620-xoncompat.pk3',  path: '/xonotic/data/xonotic-20230620-xoncompat.pk3',  label: 'Compatibility Data', sizeMB: 3 },
	{ relpath: 'key_0.d0pk',  path: '/xonotic/key_0.d0pk',  label: 'Game Key', sizeMB: 1 },
	{ relpath: 'data/xonotic-20230620-data.pk3',  path: '/xonotic/data/xonotic-20230620-data.pk3',  label: 'Game Data',  sizeMB: 318 },
	{ relpath: 'data/xonotic-20230620-maps.pk3',  path: '/xonotic/data/xonotic-20230620-maps.pk3',  label: 'Maps',       sizeMB: 626 }
];

var XONOTIC_PK3_CACHE_NAME = "xonotic-pk3-cache-v2";
window._pk3Progress = {};

function joinGameAssetUrl(base, relpath) {
	return base.replace(/\/?$/, "/") + String(relpath).replace(/^\//, "");
}

function showPk3Fatal(message) {
	try {
		var el = document.getElementById("status");
		if (el) el.textContent = message;
	} catch (e) {}
	try {
		console.error(message);
	} catch (e) {}
}

function fileExistsInFS(path) {
	try {
		if (typeof FS === "undefined" || typeof FS.analyzePath !== "function")
			return false;
		var o = FS.analyzePath(path);
		return !!(o && o.exists);
	} catch (e) {
		return false;
	}
}

function fetchPK3(file, depName) {
	var bases = window._xonoticAssetBases && window._xonoticAssetBases.length
		? window._xonoticAssetBases
		: [ new URL("/game/", window.location.href).href ];
	var key = file.relpath;

	if (fileExistsInFS(file.path)) {
		if (_isDebug) console.log("Using embedded package data:", file.label, file.path);
		return;
	}

	window._pk3Progress[key] = { loaded: 0, total: file.sizeMB * 1048576, label: file.label, done: false };
	Module.addRunDependency(depName);

	function finishFromBuffer(buffer, cacheApi, cacheUrl) {
		var data = new Uint8Array(buffer);
		try {
			FS.writeFile(file.path, data);
		} catch (err) {
			console.error("Failed to write " + file.path + ":", err);
			showPk3Fatal("Could not write game data to virtual filesystem.");
			try { Module.removeRunDependency(depName); } catch (e) {}
			return;
		}
		window._pk3Progress[key].loaded = window._pk3Progress[key].total;
		window._pk3Progress[key].done = true;
		if (cacheApi && cacheUrl && buffer) {
			var res = new Response(buffer, {
				headers: { "Content-Type": "application/octet-stream", "Cache-Control": "public, max-age=31536000, immutable" }
			});
			cacheApi.put(cacheUrl, res);
		}
		Module.removeRunDependency(depName);
	}

	function startDownload(cacheApi) {
		downloadPK3(file, depName, cacheApi, 0);
	}

	if ("caches" in window) {
		caches.open(XONOTIC_PK3_CACHE_NAME).then(function(cache) {
			function tryCache(baseIdx) {
				if (baseIdx >= bases.length) {
					startDownload(cache);
					return;
				}
				var url = joinGameAssetUrl(bases[baseIdx], file.relpath);
				cache.match(url).then(function(response) {
					if (response) {
						response.arrayBuffer().then(function(buffer) {
							finishFromBuffer(buffer, cache, url);
						});
					} else {
						tryCache(baseIdx + 1);
					}
				});
			}
			tryCache(0);
		}).catch(function() {
			startDownload(null);
		});
	} else {
		startDownload(null);
	}
}

function downloadPK3(file, depName, cache, baseIndex) {
	var bases = window._xonoticAssetBases && window._xonoticAssetBases.length
		? window._xonoticAssetBases
		: [ new URL("/game/", window.location.href).href ];
	var idx = typeof baseIndex === "number" ? baseIndex : 0;
	var key = file.relpath;

	if (idx >= bases.length) {
		showPk3Fatal("Missing game data: " + file.label + " — click Retry to try again.");
		try { Module.removeRunDependency(depName); } catch (e) {}
		return;
	}

	var url = joinGameAssetUrl(bases[idx], file.relpath);
	var xhr = new XMLHttpRequest();
	xhr.open("GET", url, true);
	xhr.responseType = "arraybuffer";

	xhr.onprogress = function(e) {
		if (e.lengthComputable) {
			window._pk3Progress[key].loaded = e.loaded;
			window._pk3Progress[key].total = e.total;
		} else {
			window._pk3Progress[key].loaded = e.loaded;
		}
	};

	xhr.onload = function() {
		if (xhr.status === 200 || xhr.status === 0) {
			var buffer = xhr.response;
			var data = new Uint8Array(buffer);
			try {
				FS.writeFile(file.path, data);
			} catch (err) {
				console.error("Failed to write " + file.path + ":", err);
				showPk3Fatal("Could not write game data.");
				try { Module.removeRunDependency(depName); } catch (e) {}
				return;
			}
			window._pk3Progress[key].loaded = window._pk3Progress[key].total;
			window._pk3Progress[key].done = true;

			if (cache) {
				var res = new Response(buffer, {
					headers: { "Content-Type": "application/octet-stream", "Cache-Control": "public, max-age=31536000, immutable" }
				});
				cache.put(url, res);
			}

			data = null;
			buffer = null;
			Module.removeRunDependency(depName);
		} else {
			downloadPK3(file, depName, cache, idx + 1);
		}
	};

	xhr.onerror = function() {
		downloadPK3(file, depName, cache, idx + 1);
	};

	xhr.send();
}

var _xonoticPk3LoaderStarted = false;

function startPk3StreamingIfNeeded() {
	if (_xonoticPk3LoaderStarted)
		return;
	_xonoticPk3LoaderStarted = true;
	for (var i = 0; i < pk3Files.length; i++)
		fetchPK3(pk3Files[i], "pk3_" + i);
}

/* Must run before Emscripten's runWithFS (first preRun item). When darkplaces-wasm.data
 * is used, runWithFS returns before pk3 bytes exist; we start HTTP/cache fetches only after
 * removeRunDependency("datafile_...") once MEMFS has the embedded pk3. */
if (!Module["preRun"])
	Module["preRun"] = [];
Module["preRun"].unshift(function () {
	try {
		if (typeof Module.removeRunDependency !== "function" || Module.removeRunDependency.__xonoticPk3Hook)
			return;
		var _origRmDep = Module.removeRunDependency;
		Module.removeRunDependency = function (dep) {
			_origRmDep.call(Module, dep);
			try {
				if (typeof dep === "string" && dep.indexOf("datafile_") === 0)
					startPk3StreamingIfNeeded();
			} catch (e) {
				console.error(e);
			}
		};
		Module.removeRunDependency.__xonoticPk3Hook = true;
	} catch (e) {}
});

// ---------------------------------------------------------------------------
// preRun: set up persistent filesystem and cloud save
// ---------------------------------------------------------------------------
if (!Module['preRun']) Module['preRun'] = [];
Module['preRun'].push(function () {
	function stdin() { return 10; }
	FS.init(stdin, null, null);

	// Persistent user data
	FS.mount(IDBFS, {}, "/home/web_user/");
	try { FS.mkdir("/home/web_user/.xonotic"); } catch (e) {}
	try { FS.mkdir("/home/web_user/.xonotic/data"); } catch (e) {}
	try { FS.symlink("/home/web_user", "/save"); } catch (e) {}

	// Sync persistent filesystem, then restore cloud save before releasing idbfs_sync
	Module.addRunDependency('idbfs_sync');
	FS.syncfs(true, function (err) {
		if (err && _isDebug) console.error("FS.syncfs error:", err);

		// Add cloud_save_restore dependency BEFORE removing idbfs_sync so callMain() waits for it
		cloudSaveRestore('cloud_save_restore');
		startCloudAutoSave();
		Module.removeRunDependency('idbfs_sync');
	});

	/* No packaged .data (no --preload-file bundle): start HTTP pk3 fetch in this preRun. */
	try {
		if (!Module.expectedDataFileDownloads)
			startPk3StreamingIfNeeded();
	} catch (e) {}
});
