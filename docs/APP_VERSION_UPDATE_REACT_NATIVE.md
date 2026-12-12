# App Version Check & Update Prompt — Backend + React Native Guide

## 1. Overview

When the mobile app opens (and whenever it comes back to the foreground), it sends its own version to the server. The server compares it with the releases the Super Admin has published and answers with one of three states:

| `status`   | Meaning                                                                 | What the app shows                                                    |
|------------|-------------------------------------------------------------------------|------------------------------------------------------------------------|
| `none`     | The app is up to date (or no releases are configured).                  | Nothing.                                                              |
| `optional` | A newer version exists. The user may skip it.                           | Dismissible popup / banner: **Update** and **Later**.                 |
| `force`    | At least one newer release is marked **Force**.                         | Full-screen blocking screen with only **Update**. The app can't be used. |

```
Mobile app (on launch / resume)
   │
   └─► GET /api/v1/public/app-version/check?platform=android&version=1.2.0&build=12&app=admin
          │
          ├─ Loads active releases for (app, platform) whose releasedAt <= now
          ├─ "newer" = releases with a higher version (or same version + higher build)
          ├─ any newer release is Force?  -> status "force"
          ├─ otherwise any newer release? -> status "optional"
          └─ otherwise                    -> status "none"

Super Admin panel → "App releases" page
   └─► /api/v1/super-admin/app-releases  (create / edit / switch off / delete releases)
```

### Why a list of releases and not one "latest version" field

A force update must stay forced even after newer optional builds ship. Example:

| Release | Type     |
|---------|----------|
| 1.3.0   | optional |
| 1.2.0   | **force** |
| 1.1.0   | optional |

- A user on **1.1.0** → `force` (they skipped the mandatory 1.2.0). The popup lists both 1.3.0 and 1.2.0 notes.
- A user on **1.2.0** → `optional` (only 1.3.0 is missing and it's optional).
- A user on **1.3.0** → `none`.

The newest release marked Force is the **minimum supported version**; the API returns it as `minimumSupportedVersion`.

---

## 2. Backend files

| File | Purpose |
|------|---------|
| `server/src/models/superAdmin/appRelease.model.js` | `AppRelease` model (collection `app_releases`). |
| `server/src/utils/semver.js` | Parses `1`, `1.2`, `1.2.3` into a sortable number. |
| `server/src/modules/superAdmin/appReleases/*` | Super Admin CRUD + `checkForUpdate()` logic. |
| `server/src/modules/public/publicAppVersion.routes.js` | Public check endpoint (no login, rate limited 60/min per IP). |
| `super/src/features/appReleases/*` | Super Admin "App releases" page. |

Every create / update / delete is written to the Super Admin audit log under the **App releases** category.

---

## 3. API reference

### 3.1 Version check (used by the mobile app)

```
GET /api/v1/public/app-version/check
```

No authentication — it must work on the login screen too.

| Query      | Required | Example   | Notes |
|------------|----------|-----------|-------|
| `platform` | yes      | `android` | `android` or `ios`. |
| `version`  | yes      | `1.2.0`   | The app's version name. Numbers only: `1`, `1.2`, `1.2.3` (a leading `v` is allowed). |
| `build`    | no       | `12`      | Android `versionCode` / iOS `CFBundleVersion`. Only used to tell two builds of the **same** version apart. |
| `app`      | no       | `admin`   | Defaults to `admin`. Lets one backend serve several apps later. |

**Response 200**

```json
{
  "status": "force",
  "updateAvailable": true,
  "forceUpdate": true,
  "currentVersion": "1.1.0",
  "currentBuildNumber": 10,
  "latestVersion": "1.3.0",
  "latestBuildNumber": 30,
  "minimumSupportedVersion": "1.2.0",
  "title": "Faster billing and inventory reports",
  "storeUrl": "https://play.google.com/store/apps/details?id=com.example.app",
  "releases": [
    {
      "version": "1.3.0",
      "buildNumber": 30,
      "updateType": "optional",
      "title": "Faster billing and inventory reports",
      "releaseNotes": "Print KOT from the order screen\nFixed crash when adding a table",
      "releasedAt": "2026-12-10T10:00:00.000Z"
    },
    {
      "version": "1.2.0",
      "buildNumber": 20,
      "updateType": "force",
      "title": "Security update",
      "releaseNotes": "Important security fixes",
      "releasedAt": "2026-11-20T10:00:00.000Z"
    }
  ],
  "checkedAt": "2026-12-12T09:30:00.000Z"
}
```

- `releases` = every release the user is missing, newest first. Empty when `status` is `none`.
- `storeUrl` = the latest release's link, or the most recent older release that has one. It can be `""` if none was set — fall back to a link hard-coded in the app.
- `releaseNotes` is plain text, one change per line → split on `\n` to render bullets.

**Errors** (body is always `{ "message": "..." }`)

| Status | When |
|--------|------|
| 400 | Missing/invalid `version`, `platform`, `build` or `app`. |
| 429 | More than 60 checks per minute from one IP. |
| 5xx / network error | Server down. **The app must not block the user in this case** (see §4.6). |

### 3.2 Super Admin endpoints (cookie auth, super admin only)

| Method | Path | Body / Query | Returns |
|--------|------|--------------|---------|
| GET    | `/api/v1/super-admin/app-releases` | `?app=admin&platform=android` (both optional) | `{ count, releases }` |
| POST   | `/api/v1/super-admin/app-releases` | release fields (below) | `201 { release }` |
| GET    | `/api/v1/super-admin/app-releases/:id` | — | `{ release }` |
| PATCH  | `/api/v1/super-admin/app-releases/:id` | any subset of the fields | `{ release }` |
| DELETE | `/api/v1/super-admin/app-releases/:id` | — | `{ message }` |

Release fields:

| Field | Type | Default | Notes |
|-------|------|---------|-------|
| `app` | string | `"admin"` | lowercase slug |
| `platform` | `"android"` \| `"ios"` | — | required on create |
| `version` | string | — | required on create; stored normalized (`1.2` → `1.2.0`); unique per app + platform |
| `buildNumber` | integer \| null | `null` | |
| `updateType` | `"optional"` \| `"force"` | `"optional"` | |
| `title` | string ≤ 120 | `""` | popup heading |
| `releaseNotes` | string ≤ 4000 | `""` | one change per line |
| `storeUrl` | string | `""` | `https://`, `market://` or `itms-apps://` |
| `isActive` | boolean | `true` | inactive releases are ignored by the check |
| `releasedAt` | ISO date | now | future date = scheduled; ignored until then |

---

## 4. React Native implementation

### 4.1 Release workflow (do this every time you ship)

1. Bump the version in the app (`versionName`/`versionCode` in `android/app/build.gradle`, `CFBundleShortVersionString`/`CFBundleVersion` in Xcode — or `version` / `android.versionCode` / `ios.buildNumber` in `app.json` for Expo).
2. Upload to Play Store / App Store and wait until the build is **live**.
3. Super Admin → **App releases** → **Add version** for that platform. Pick **Optional** or **Force**.
   - If the store review isn't finished yet, set **Goes live at** to a later time, or keep the release switched off and switch it on when the store build is live. **Never force an update that users can't download yet** — they'd be locked out.
4. Do this separately for Android and iOS (they're often approved at different times).

> First time: add a release for the version that is live today on each platform so the store link is saved.

### 4.2 Install packages

Pick the one matching your project:

```bash
# Bare React Native
npm install react-native-device-info @react-native-async-storage/async-storage

# Expo
npx expo install expo-application @react-native-async-storage/async-storage
```

Optional (Android only): `sp-react-native-in-app-updates` gives the native Google Play in-app update sheet. Not required — opening the store link works everywhere.

### 4.3 Read the installed version

```js
// src/features/appUpdate/appInfo.js
import { Platform } from 'react-native';

// Bare RN:
import DeviceInfo from 'react-native-device-info';
export const getAppInfo = () => ({
  platform: Platform.OS,                 // 'android' | 'ios'
  version: DeviceInfo.getVersion(),      // "1.2.0"
  build: DeviceInfo.getBuildNumber(),    // "12"
});

// Expo instead:
// import * as Application from 'expo-application';
// export const getAppInfo = () => ({
//   platform: Platform.OS,
//   version: Application.nativeApplicationVersion,
//   build: Application.nativeBuildVersion,
// });
```

Use the **native** version (above), not `package.json`'s version — that's what the store build actually has.

### 4.4 API call

```js
// src/features/appUpdate/appUpdateApi.js
import { API_URL } from '../../config';        // e.g. https://api.yourdomain.com
import { getAppInfo } from './appInfo';

const APP_KEY = 'admin';

export async function fetchUpdateStatus({ timeoutMs = 8000 } = {}) {
  const { platform, version, build } = getAppInfo();
  if (platform !== 'android' && platform !== 'ios') return null;

  const params = new URLSearchParams({ platform, version, app: APP_KEY });
  if (build && /^\d+$/.test(String(build))) params.set('build', String(build));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}/api/v1/public/app-version/check?${params}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;          // never block the user on a server problem
    return await res.json();
  } catch {
    return null;                       // offline / timeout -> treat as "no info"
  } finally {
    clearTimeout(timer);
  }
}
```

If the app uses an axios client with auth interceptors, it's fine to use it here too — just make sure a 401 from elsewhere can't break this call (the endpoint is public).

### 4.5 Remembering "Later" and caching a force result

Rules:

- **Optional**: after the user taps **Later**, don't show the popup again for that same `latestVersion` for 24 hours. A new version shows the popup again right away.
- **Force**: never dismissible. Cache the last `force` response so that if the user is offline on the next launch, they still see the blocking screen (they can't bypass it by turning on airplane mode). Clear the cache when a check returns `none` / `optional`, or when the installed version is now ≥ the cached `minimumSupportedVersion`.

```js
// src/features/appUpdate/updateStorage.js
import AsyncStorage from '@react-native-async-storage/async-storage';

const SKIP_KEY = 'appUpdate.skipped';       // { version, until }
const FORCE_KEY = 'appUpdate.lastForce';    // last "force" response

const SKIP_HOURS = 24;

export async function wasSkipped(version) {
  const raw = await AsyncStorage.getItem(SKIP_KEY);
  if (!raw) return false;
  const { version: skipped, until } = JSON.parse(raw);
  return skipped === version && Date.now() < until;
}

export function skipVersion(version) {
  return AsyncStorage.setItem(
    SKIP_KEY,
    JSON.stringify({ version, until: Date.now() + SKIP_HOURS * 3600 * 1000 }),
  );
}

export async function getCachedForce() {
  const raw = await AsyncStorage.getItem(FORCE_KEY);
  return raw ? JSON.parse(raw) : null;
}

export const setCachedForce = (result) =>
  AsyncStorage.setItem(FORCE_KEY, JSON.stringify(result));

export const clearCachedForce = () => AsyncStorage.removeItem(FORCE_KEY);
```

### 4.6 The hook: check on launch and on resume

```js
// src/features/appUpdate/useAppUpdate.js
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { fetchUpdateStatus } from './appUpdateApi';
import { getAppInfo } from './appInfo';
import {
  clearCachedForce, getCachedForce, setCachedForce, skipVersion, wasSkipped,
} from './updateStorage';

const RECHECK_MS = 30 * 60 * 1000; // re-check on resume at most every 30 min

/** Numeric compare of "1.2.3" style versions: -1 / 0 / 1. */
export function compareVersions(a = '0', b = '0') {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}

/**
 * Returns
 *   update   null | API response (status "optional" or "force")
 *   mode     "none" | "optional" | "force"
 *   dismiss  call on "Later" (optional only)
 */
export default function useAppUpdate() {
  const [update, setUpdate] = useState(null);
  const lastCheck = useRef(0);
  const running = useRef(false);

  const check = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    lastCheck.current = Date.now();
    try {
      const result = await fetchUpdateStatus();

      if (!result) {
        // Offline / server error: only a previously cached force still applies,
        // and only if this install is still below the minimum supported version.
        const cached = await getCachedForce();
        const { version } = getAppInfo();
        if (cached && compareVersions(version, cached.minimumSupportedVersion) < 0) {
          setUpdate(cached);
        } else {
          if (cached) await clearCachedForce();
          setUpdate(null);
        }
        return;
      }

      if (result.status === 'force') {
        await setCachedForce(result);
        setUpdate(result);
        return;
      }

      await clearCachedForce();

      if (result.status === 'optional' && !(await wasSkipped(result.latestVersion))) {
        setUpdate(result);
      } else {
        setUpdate(null);
      }
    } finally {
      running.current = false;
    }
  }, []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastCheck.current > RECHECK_MS) check();
    });
    return () => sub.remove();
  }, [check]);

  const dismiss = useCallback(async () => {
    if (!update || update.status === 'force') return;
    await skipVersion(update.latestVersion);
    setUpdate(null);
  }, [update]);

  return { update, mode: update?.status ?? 'none', dismiss, recheck: check };
}
```

Tip: when the user comes back from the store after updating, the app process usually restarts and the next launch check returns `none`. If it doesn't restart, the `AppState` listener re-checks — for the force screen, call `recheck()` directly on resume (shown below) so it clears without waiting 30 minutes.

### 4.7 Opening the store

```js
// src/features/appUpdate/openStore.js
import { Linking, Platform } from 'react-native';

// Fallbacks if the Super Admin didn't set a link.
const ANDROID_PACKAGE = 'com.yourcompany.app';
const IOS_APP_ID = '0000000000';

export async function openStore(storeUrl) {
  const fallback = Platform.select({
    android: `market://details?id=${ANDROID_PACKAGE}`,
    ios: `itms-apps://apps.apple.com/app/id${IOS_APP_ID}`,
  });
  const web = Platform.select({
    android: `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`,
    ios: `https://apps.apple.com/app/id${IOS_APP_ID}`,
  });

  for (const url of [storeUrl, fallback, web].filter(Boolean)) {
    try {
      await Linking.openURL(url);
      return;
    } catch {
      // try the next one
    }
  }
}
```

Android 11+: to use `Linking.canOpenURL` with `market://` you need a `<queries>` entry in `AndroidManifest.xml`; the code above uses `openURL` with try/catch, so it isn't needed.

### 4.8 UI components

**Optional update** — a bottom sheet / modal the user can close.

```jsx
// src/features/appUpdate/OptionalUpdateModal.jsx
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openStore } from './openStore';

export default function OptionalUpdateModal({ update, onLater }) {
  const notes = update.releases
    .flatMap((r) => r.releaseNotes.split('\n'))
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 8);

  return (
    <Modal transparent animationType="slide" visible onRequestClose={onLater}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.kicker}>Update available · v{update.latestVersion}</Text>
          <Text style={styles.title}>{update.title || 'A new version is ready'}</Text>

          {notes.length > 0 && (
            <ScrollView style={styles.notes}>
              {notes.map((line, i) => (
                <Text key={i} style={styles.note}>•  {line}</Text>
              ))}
            </ScrollView>
          )}

          <Pressable style={styles.primary} onPress={() => openStore(update.storeUrl)}>
            <Text style={styles.primaryText}>Update now</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={onLater}>
            <Text style={styles.secondaryText}>Later</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, paddingBottom: 36 },
  kicker: { fontSize: 13, color: '#64748b', marginBottom: 6 },
  title: { fontSize: 20, fontWeight: '700', color: '#0f172a', marginBottom: 12 },
  notes: { maxHeight: 180, marginBottom: 20 },
  note: { fontSize: 15, color: '#334155', lineHeight: 22 },
  primary: { backgroundColor: '#165823', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  secondary: { paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  secondaryText: { color: '#64748b', fontSize: 15 },
});
```

**Force update** — a full-screen view rendered **instead of** the app (not a modal on top of it, so navigation and API calls behind it can't run).

```jsx
// src/features/appUpdate/ForceUpdateScreen.jsx
import { useEffect } from 'react';
import { AppState, BackHandler, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openStore } from './openStore';

export default function ForceUpdateScreen({ update, onResume }) {
  // Android back button must not escape this screen.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => sub.remove();
  }, []);

  // Re-check as soon as the user returns from the store.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && onResume?.());
    return () => sub.remove();
  }, [onResume]);

  const notes = update.releases
    .flatMap((r) => r.releaseNotes.split('\n'))
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.body}>
        <Text style={styles.title}>Update required</Text>
        <Text style={styles.subtitle}>
          {update.title ||
            `This version (v${update.currentVersion}) is no longer supported. Please update to v${update.latestVersion} to continue.`}
        </Text>
        {notes.length > 0 && (
          <ScrollView style={styles.notes}>
            {notes.map((line, i) => (
              <Text key={i} style={styles.note}>•  {line}</Text>
            ))}
          </ScrollView>
        )}
      </View>
      <Pressable style={styles.primary} onPress={() => openStore(update.storeUrl)}>
        <Text style={styles.primaryText}>Update now</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#fff', padding: 24, justifyContent: 'space-between' },
  body: { flex: 1, justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  subtitle: { fontSize: 16, color: '#475569', lineHeight: 23, marginBottom: 20 },
  notes: { maxHeight: 240 },
  note: { fontSize: 15, color: '#334155', lineHeight: 22 },
  primary: { backgroundColor: '#165823', borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginBottom: 12 },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
```

### 4.9 Wire it into the app root

Put the gate **above** navigation and auth, so it also runs on the login screen.

```jsx
// src/features/appUpdate/AppUpdateGate.jsx
import ForceUpdateScreen from './ForceUpdateScreen';
import OptionalUpdateModal from './OptionalUpdateModal';
import useAppUpdate from './useAppUpdate';

export default function AppUpdateGate({ children }) {
  const { update, mode, dismiss, recheck } = useAppUpdate();

  if (mode === 'force') return <ForceUpdateScreen update={update} onResume={recheck} />;

  return (
    <>
      {children}
      {mode === 'optional' && <OptionalUpdateModal update={update} onLater={dismiss} />}
    </>
  );
}
```

```jsx
// App.jsx
export default function App() {
  return (
    <ThemeProvider>
      <AppUpdateGate>
        <AuthProvider>
          <NavigationContainer>{/* ... */}</NavigationContainer>
        </AuthProvider>
      </AppUpdateGate>
    </ThemeProvider>
  );
}
```

The first check runs in the background, so the app opens normally. If you'd rather never show even a second of the app to a force-blocked user, show your splash screen until the first check resolves (give it the 8 s timeout from §4.4 so a slow network can't hang the launch).

### 4.10 Optional: native Google Play in-app update (Android)

For a smoother Android experience you can show Play's own update sheet instead of opening the store:

- `status === 'force'` → `IMMEDIATE` in-app update (full-screen Play flow).
- `status === 'optional'` → `FLEXIBLE` (downloads in background).

Keep the server check as the source of truth for *whether* and *how hard* to prompt; use the library only for *how* to install. If the in-app flow fails (sideloaded build, no Play services), fall back to `openStore()`. iOS has no equivalent — always open the App Store.

---

## 5. Testing checklist

1. Super Admin → App releases → add **Android 1.0.0 Optional** with the Play Store link.
2. Run the app built as `1.0.0` → nothing shown.
3. Add **1.1.0 Optional** → reopen app → optional popup. Tap **Later** → reopen → no popup (24 h). Add **1.2.0** → popup again.
4. Edit 1.1.0 to **Force** → reopen → blocking screen; Android back does nothing.
5. Turn on airplane mode, kill and reopen → still blocked (cached force).
6. Switch 1.1.0 off (inactive) → reopen → back to optional (1.2.0).
7. Stop the server → app opens normally (no popup, no block — unless a force was cached).
8. Quick manual call:

```bash
curl "http://localhost:3000/api/v1/public/app-version/check?platform=android&version=1.0.0&build=1"
```

---

## 6. Edge cases handled

- **Store review lag** — use *Goes live at* or keep the release inactive until the store build is live.
- **Pulled / bad build** — switch the release off; the check ignores it immediately.
- **Skipped force update** — still forced even when newer optional versions exist on top.
- **Same version, rebuilt** — send `build`; a higher `buildNumber` on the same version counts as newer.
- **Platforms ship separately** — Android and iOS releases are fully independent.
- **Server down / offline** — the app never blocks because of a failed check, except a force result that was already cached.
- **Several apps** — use `app=customer` (etc.) when you add another mobile app; each has its own release list.
