/**
 * FamilyOS — Alexa Local Bridge  v2
 *
 * WHY proxy-based login:
 *   Amazon blocks automated email/password auth from new IPs (bot detection).
 *   alexa-remote2 ships a local HTTP proxy: you log in through your real browser,
 *   cookies are captured automatically. This is the only reliable approach.
 *
 * Flow:
 *   1.  POST /api/proxy/start  → starts local proxy, opens browser on this Mac
 *   2.  User completes Amazon login in the browser window
 *   3.  GET  /api/status       → poll until { connected: true }
 *   4.  Subsequent restarts:   saved session auto-reconnects (no proxy needed)
 */

require('dotenv').config();
const { exec }    = require('child_process');
const express     = require('express');
const cors        = require('cors');
const fs          = require('fs');
const path        = require('path');
const AlexaRemote = require('alexa-remote2');

const app          = express();
const PORT         = process.env.PORT || 3001;
const PROXY_PORT   = 3456;
const COOKIE_FILE  = path.join(__dirname, '.alexa-session.json');

app.use(cors());
app.use(express.json());

// ── STATE ─────────────────────────────────────────────────────────────────
let alexa         = null;
let connected     = false;
let proxyRunning  = false;
let proxyUrl      = '';
let deviceCache   = [];
let echoDevices   = [];

// ── SESSION PERSISTENCE ──────────────────────────────────────────────────
function saveSession(data) {
  // Always merge so a partial update doesn't wipe good keys
  const prev   = loadSession() ?? {};
  const merged = { ...prev, ...data, savedAt: new Date().toISOString() };
  try { fs.writeFileSync(COOKIE_FILE, JSON.stringify(merged, null, 2)); } catch (_) {}
}
function loadSession() {
  try { return JSON.parse(fs.readFileSync(COOKIE_FILE, 'utf8')); } catch (_) { return null; }
}
function clearSession() {
  try { fs.unlinkSync(COOKIE_FILE); } catch (_) {}
}
// Capture whatever alexa has right now and persist it
function snapshotSession() {
  if (!alexa) return;
  const frd    = alexa.formerRegistrationData;
  const cookie = alexa.cookieData;
  console.log(`Snapshot — cookieLen=${String(cookie ?? '').length}  frd=${!!frd}`);
  // Prefer formerRegistrationData (full device registration) over raw cookie string
  saveSession({
    cookie:               typeof frd === 'object' && frd ? frd : cookie,
    formerRegistrationData: typeof frd === 'object' && frd ? frd : null,
  });
}

// ── DEVICE HELPERS ────────────────────────────────────────────────────────
const TYPE_EMOJI = {
  LIGHT: '💡', SWITCH: '🔌', THERMOSTAT: '❄️', SMARTLOCK: '🔒',
  FAN: '🌀', VACUUM_CLEANER: '🤖', ENTERTAINMENT: '📺', TV: '📺',
  CAMERA: '📷', AIR_CONDITIONER: '❄️', COFFEE_MAKER: '☕',
};
const emojiFor = t => TYPE_EMOJI[t?.toUpperCase()] ?? '⚡';

function isRoborock(d) {
  return d.type === 'VACUUM_CLEANER'
    || d.name.toLowerCase().includes('roborock')
    || d.name.toLowerCase().includes('vacuum');
}

function entitiesToDevices(raw) {
  // alexa-remote2 returns different shapes depending on version + account type.
  // Try every known location in order.
  let list = [];
  if (Array.isArray(raw))                             list = raw;
  else if (Array.isArray(raw?.entities))              list = raw.entities;
  else if (Array.isArray(raw?.smarthomeDevices))      list = raw.smarthomeDevices;
  else if (raw?.smarthomeApplianceDetailResponse)     list = raw.smarthomeApplianceDetailResponse.document ?? [];

  // Accept any entity that looks like a controllable device.
  // We used to require entityType==='APPLIANCE' but some accounts return
  // DEVICE / GROUP / null, so skip the filter and let name/id be the guard.
  return list
    .filter(e => e && (e.entityId || e.applianceId) && (e.friendlyName || e.name))
    .map(e => ({
      id:    e.entityId    ?? e.applianceId,
      name:  e.friendlyName ?? e.name,
      type:  e.deviceType  ?? e.applianceTypes?.[0] ?? 'SWITCH',
      emoji: emojiFor(e.deviceType ?? e.applianceTypes?.[0]),
      raw:   e,
    }));
}

// Room name → emoji
function roomEmoji(name) {
  const n = (name ?? '').toLowerCase();
  if (n.includes('bathroom') || n.includes('bath'))              return '🛁';
  if (n.includes('kitchen'))                                     return '🍳';
  if (n.includes('bedroom') || n.includes('bed'))                return '🛏️';
  if (n.includes('living') || n.includes('lounge'))              return '🛋️';
  if (n.includes('outdoor') || n.includes('outside')
   || n.includes('garden') || n.includes('yard'))                return '🌿';
  if (n.includes('office') || n.includes('study'))               return '💼';
  if (n.includes('garage'))                                      return '🚗';
  if (n.includes('dining'))                                      return '🍽️';
  return '💡';
}

function prefetchDevices() {
  if (!connected || !alexa) return;

  // 1. Try the standard smart-home entities API first
  alexa.getSmarthomeDevices((err, data) => {
    const direct = err ? [] : entitiesToDevices(data);

    if (direct.length > 0) {
      deviceCache = direct;
      console.log(`✅ ${deviceCache.length} devices from smarthomeDevices`);
      return;
    }

    // 2. Fall back: extract controllable entities from smarthome GROUPS
    //    This covers accounts where devices are registered via skills
    //    rather than the standard smart-home entity API.
    alexa.getSmarthomeGroups((gErr, gData) => {
      if (gErr) { console.error('getSmarthomeGroups error:', gErr.message); return; }

      const groups   = gData?.applianceGroups ?? [];
      const devices  = [];

      groups.forEach(g => {
        const endpoints = g.chrEndpoints ?? [];
        if (endpoints.length === 0) return;

        if (endpoints.length === 1) {
          // Single device in room → use room name directly
          devices.push({
            id:    endpoints[0].entityId,
            name:  g.name,
            type:  'SWITCH',
            emoji: roomEmoji(g.name),
            raw:   { entityId: endpoints[0].entityId, entityType: 'APPLIANCE', groupId: g.groupId },
          });
        } else {
          // Multiple devices in room → label each
          endpoints.forEach((ep, i) => {
            devices.push({
              id:    ep.entityId,
              name:  endpoints.length > 1 ? `${g.name} ${i + 1}` : g.name,
              type:  'SWITCH',
              emoji: roomEmoji(g.name),
              raw:   { entityId: ep.entityId, entityType: 'APPLIANCE', groupId: g.groupId },
            });
          });
        }
      });

      deviceCache = devices;
      console.log(`✅ ${deviceCache.length} devices loaded from ${groups.length} Alexa groups`);
    });
  });

  // Always fetch Echo devices for text-command fallback (Roborock etc.)
  alexa.getDevices((err, data) => {
    if (err || !data?.devices) return;
    echoDevices = data.devices.filter(d => d.deviceFamily === 'ECHO');
    console.log(`Echo devices: ${echoDevices.map(d => d.accountName).join(', ')}`);
  });
}

// ── COMMON INIT OPTIONS ───────────────────────────────────────────────────
function baseOptions(session) {
  return {
    alexaServiceHost:     'alexa.amazon.com',
    amazonPage:           'amazon.com',
    acceptLanguage:       'en-US',
    deviceAppName:        'FamilyOS',
    deviceSerial:         session?.formerRegistrationData?.deviceSerial ?? 'FamilyOS-Bridge-001',
    useWsMqtt:            false,
    cookieRefreshInterval:0,
    cookie:               session?.cookie               ?? '',
    formerRegistrationData: session?.formerRegistrationData ?? null,
  };
}

// ── RECONNECT WITH SAVED SESSION (no proxy needed) ────────────────────────
function reconnectWithSession() {
  const session = loadSession();
  // Accept any session that has either a formerRegistrationData object OR a non-trivial cookie
  const hasFrd    = typeof session?.formerRegistrationData === 'object' && !!session.formerRegistrationData;
  const hasCookie = typeof session?.cookie === 'string' && session.cookie.length > 8;
  const hasFrdObj = typeof session?.cookie === 'object' && !!session?.cookie; // frd stored under cookie key
  if (!hasFrd && !hasCookie && !hasFrdObj) {
    console.log('No usable saved session found.');
    return;
  }

  console.log(`Reconnecting — frd=${hasFrd}  cookieLen=${String(session?.cookie ?? '').length}`);
  if (alexa) { try { alexa.stopProxyServer?.(); } catch (_) {} }
  alexa     = new AlexaRemote();
  connected = false;

  alexa.init(baseOptions(session), (err) => {
    if (err) {
      console.warn('Session reconnect failed:', err.message ?? err);
      // Don't wipe the session — user can re-login from app without losing data
      return;
    }
    connected    = true;
    proxyRunning = false;
    console.log('✅ Reconnected with saved session');
    snapshotSession();
    prefetchDevices();
  });

  alexa.on('cookie', (_cookie, _csrf, frd) => {
    snapshotSession();
    if (frd) saveSession({ formerRegistrationData: frd });
  });
}

// ── PROXY-BASED FIRST LOGIN ───────────────────────────────────────────────
function startProxyLogin() {
  console.log('Starting Amazon proxy login…');
  if (alexa) { try { alexa.stopProxyServer?.(); } catch (_) {} }
  alexa        = new AlexaRemote();
  connected    = false;
  proxyRunning = false;

  alexa.init({
    ...baseOptions(null),
    setupProxy:       true,
    proxyOnly:        true,               // skip direct e/p, go straight to browser proxy
    proxyOwnIp:       '127.0.0.1',
    proxyPort:        PROXY_PORT,
    proxyListenBind:  '0.0.0.0',
    proxyLogLevel:    'warn',
  }, (err) => {
    if (!err) {
      // ── Success (user completed login in browser) ──────────────────────
      connected    = true;
      proxyRunning = false;
      proxyUrl     = '';
      console.log('✅ Alexa login complete via browser proxy');
      snapshotSession();
      prefetchDevices();
      return;
    }

    // ── Proxy is running — waiting for user ──────────────────────────────
    // Error message contains the URL, e.g.:
    //   "… opening http://127.0.0.1:3456/ with your browser."
    const urlMatch = err.message?.match(/http:\/\/[\d.]+:\d+\/?/);
    proxyUrl       = urlMatch ? urlMatch[0] : `http://127.0.0.1:${PROXY_PORT}/`;
    proxyRunning   = true;
    console.log(`🌐 Proxy listening — open in browser: ${proxyUrl}`);

    // Auto-open browser on macOS
    exec(`open "${proxyUrl}"`, openErr => {
      if (openErr) console.warn('Could not auto-open browser:', openErr.message);
      else         console.log('🖥  Browser opened automatically');
    });
  });

  alexa.on('cookie', (_cookie, _csrf, frd) => {
    snapshotSession();
    if (frd) saveSession({ formerRegistrationData: frd });
  });
}

// ── AUTO-RECONNECT ON STARTUP ─────────────────────────────────────────────
reconnectWithSession();

// ── ROUTES ────────────────────────────────────────────────────────────────

/** Poll from the app to check connection + proxy state */
app.get('/api/status', (_req, res) => {
  res.json({ connected, proxyRunning, proxyUrl, deviceCount: deviceCache.length });
});

/**
 * Kick off browser proxy login.
 * Call this once from Settings — then poll /api/status until connected.
 */
app.post('/api/proxy/start', (_req, res) => {
  if (connected) return res.json({ connected: true, message: 'Already connected' });
  startProxyLogin();
  // Response comes back immediately — client should poll /api/status
  res.json({ started: true, message: 'Proxy starting. Check /api/status for progress.' });
});

/** Clear saved session and disconnect */
app.post('/api/logout', (_req, res) => {
  clearSession();
  connected    = false;
  proxyRunning = false;
  deviceCache  = [];
  try { alexa?.stopProxyServer?.(); } catch (_) {}
  res.json({ success: true });
});

/** Comprehensive debug — open http://localhost:3001/api/debug in your browser */
app.get('/api/debug', (_req, res) => {
  if (!connected) return res.status(503).json({ error: 'Not connected' });

  const out = {};
  let done  = 0;
  const total = 4;
  const finish = () => { if (++done === total) res.json(out); };

  // 1. Smart home entities (lights, switches, etc.)
  alexa.getSmarthomeDevices((err, data) => {
    out.smarthomeDevices = err ? { error: err.message } : data;
    finish();
  });

  // 2. All Alexa devices (Echo speakers, Fire TV, etc.)
  alexa.getDevices((err, data) => {
    out.alexaDevices = err ? { error: err.message }
      : (data?.devices ?? []).map(d => ({ name: d.accountName, family: d.deviceFamily, type: d.deviceType, serial: d.serialNumber }));
    finish();
  });

  // 3. Smart home groups
  alexa.getSmarthomeGroups((err, data) => {
    out.smarthomeGroups = err ? { error: err.message } : data;
    finish();
  });

  // 4. Behaviour/capability definitions (lists what actions are available)
  alexa.getSmarthomeBehaviourActionDefinitions((err, data) => {
    out.behaviourDefs = err ? { error: err.message }
      : (Array.isArray(data) ? data.slice(0, 5) : data); // first 5 to keep it readable
    finish();
  });
});

/** List smart home devices */
app.get('/api/devices', (_req, res) => {
  if (!connected) return res.status(503).json({ error: 'Not connected. Open Settings → Browser Login.' });
  if (deviceCache.length > 0)
    return res.json({ devices: deviceCache.map(({ id, name, type, emoji }) => ({ id, name, type, emoji })) });

  alexa.getSmarthomeDevices((err, data) => {
    if (err) return res.status(500).json({ error: err.message });
    deviceCache = entitiesToDevices(data);
    res.json({ devices: deviceCache.map(({ id, name, type, emoji }) => ({ id, name, type, emoji })) });
  });
});

/** Live power-state query */
app.get('/api/devices/:id/state', (req, res) => {
  if (!connected) return res.status(503).json({ error: 'Not connected' });
  const device = deviceCache.find(d => d.id === req.params.id);
  if (!device) return res.status(404).json({ error: 'Device not in cache' });

  alexa.querySmarthomeDevices(
    [{ entityId: device.id, entityType: 'APPLIANCE' }],
    ['powerState'], 'APPLIANCE',
    (err, result) => {
      if (err) return res.status(500).json({ error: err.message });
      const state = result?.deviceStates?.[0]?.capabilityStates?.find(s => s.name === 'powerState');
      res.json({ on: state?.value === 'ON' ?? null });
    }
  );
});

app.post('/api/devices/:id/on',  (req, res) => deviceCommand(req, res, 'turnOn'));
app.post('/api/devices/:id/off', (req, res) => deviceCommand(req, res, 'turnOff'));

function deviceCommand(req, res, action) {
  if (!connected) return res.status(503).json({ error: 'Not connected' });
  const device = deviceCache.find(d => d.id === req.params.id);
  if (!device) return res.status(404).json({ error: 'Device not found — refresh devices first' });

  alexa.executeSmarthomeDeviceAction(
    [{ entityId: device.id, entityType: 'APPLIANCE' }],
    [{ type: action }],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ success: true, action });
    }
  );
}

/** Roborock — device API first, text command fallback */
app.post('/api/roborock/:action', (req, res) => {
  if (!connected) return res.status(503).json({ error: 'Not connected' });
  const { action } = req.params;
  const robo = deviceCache.find(isRoborock);

  if (robo) {
    return alexa.executeSmarthomeDeviceAction(
      [{ entityId: robo.id, entityType: 'APPLIANCE' }],
      [{ type: action === 'start' ? 'turnOn' : 'turnOff' }],
      (err) => err ? sendTextCmd(res, action === 'start' ? 'start cleaning' : 'go home') : res.json({ success: true, method: 'device-api' })
    );
  }
  sendTextCmd(res, action === 'start' ? 'start cleaning' : 'go home');
});

function sendTextCmd(res, command) {
  const echo = echoDevices[0];
  if (!echo) return res.status(404).json({ error: 'No Roborock found and no Echo device available for text command.' });
  alexa.sendMessage(echo.serialNumber, echo.deviceType, echo.clusterMembers, command,
    (err) => err ? res.status(500).json({ error: err.message }) : res.json({ success: true, method: 'text-command' })
  );
}

// ── START ─────────────────────────────────────────────────────────────────
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🏠 FamilyOS Alexa Bridge  →  http://0.0.0.0:${PORT}`);
  console.log('   First time? Open the app → Settings → Browser Login\n');
});
