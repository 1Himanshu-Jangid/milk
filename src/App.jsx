import React, { useEffect, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import { Cloud, Milk, ShieldCheck } from 'lucide-react';
import {
  applyAuthPersistence,
  auth,
  createGoogleProvider,
  isFirebaseConfigured,
} from './firebase';
import OwnerDashboard from './components/OwnerDashboard';

const REDIRECT_FLAG = 'milk_auth_redirect_pending';
const REMEMBER_ME_KEY = 'milk_remember_me';
const REMEMBERED_EMAIL_KEY = 'milk_remembered_email';

function readRememberMePref() {
  try {
    return localStorage.getItem(REMEMBER_ME_KEY) !== '0';
  } catch {
    return true;
  }
}

function readRememberedEmail() {
  try {
    return localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
  } catch {
    return '';
  }
}

function writeRememberMePref(enabled) {
  try {
    localStorage.setItem(REMEMBER_ME_KEY, enabled ? '1' : '0');
    if (!enabled) {
      localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function writeRememberedEmail(email) {
  try {
    if (email) {
      localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
    } else {
      localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

function formatAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/cancelled-popup-request') {
    return 'Previous sign-in was cancelled. Please tap Continue with Google once.';
  }
  if (code === 'auth/unauthorized-domain') {
    return `Domain "${window.location.hostname}" is not authorized in Firebase Authentication Settings.`;
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while connecting to Google. Check your internet connection and try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'This email is linked with a different sign-in method in Firebase.';
  }
  if (code === 'auth/web-storage-unsupported') {
    return 'Browser storage/cookies are blocked. Please enable cookies in Chrome for this site.';
  }
  return err?.message || 'Google sign-in failed. Please try again.';
}

function shouldFallbackToRedirect(err) {
  const code = err?.code || '';
  return (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(isFirebaseConfigured);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');
  const [rememberMe, setRememberMe] = useState(readRememberMePref);
  const [rememberedEmail, setRememberedEmail] = useState(readRememberedEmail);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) return;
    let active = true;

    const hadPendingRedirect = sessionStorage.getItem(REDIRECT_FLAG) === '1';
    let redirectDone = !hadPendingRedirect;

    const syncRememberedUser = (firebaseUser) => {
      if (!firebaseUser) return;
      if (readRememberMePref()) {
        if (firebaseUser.email) {
          writeRememberedEmail(firebaseUser.email);
          setRememberedEmail(firebaseUser.email);
        }
        if (navigator.storage?.persist) {
          navigator.storage.persist().catch(() => {});
        }
      }
    };

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (!active) return;
      if (firebaseUser) {
        sessionStorage.removeItem(REDIRECT_FLAG);
        redirectDone = true;
        syncRememberedUser(firebaseUser);
      }
      setUser(firebaseUser);
      if (redirectDone) {
        setCheckingAuth(false);
      }
      setSigningIn(false);
    });

    (async () => {
      try {
        if (typeof auth.authStateReady === 'function') {
          await auth.authStateReady();
        }
        const result = await getRedirectResult(auth);
        if (!active) return;
        if (result?.user) {
          sessionStorage.removeItem(REDIRECT_FLAG);
          syncRememberedUser(result.user);
        } else if (hadPendingRedirect && !auth.currentUser) {
          sessionStorage.removeItem(REDIRECT_FLAG);
          setAuthError(
            'Chrome blocked cross-site sign-in storage during redirect. Please allow Pop-ups and Third-party cookies for this site in Chrome settings, then tap Continue with Google.'
          );
        }
      } catch (err) {
        sessionStorage.removeItem(REDIRECT_FLAG);
        if (active && err?.code !== 'auth/popup-closed-by-user') {
          setAuthError(formatAuthError(err));
        }
      } finally {
        redirectDone = true;
        if (active) setCheckingAuth(false);
      }
    })();

    return () => {
      active = false;
      unsub();
    };
  }, []);

  function handleRememberMeChange(checked) {
    setRememberMe(checked);
    writeRememberMePref(checked);
    if (!checked) {
      setRememberedEmail('');
    }
  }

  async function startRedirectLogin(provider) {
    sessionStorage.setItem(REDIRECT_FLAG, '1');
    await signInWithRedirect(auth, provider);
  }

  async function signInWithGoogleProvider(providerOptions, { signOutOnFailure = false } = {}) {
    await applyAuthPersistence(rememberMe);
    const provider = createGoogleProvider(providerOptions);
    try {
      await signInWithPopup(auth, provider);
      return true;
    } catch (err) {
      if (shouldFallbackToRedirect(err)) {
        try {
          await startRedirectLogin(provider);
          return false;
        } catch (redirErr) {
          sessionStorage.removeItem(REDIRECT_FLAG);
          setAuthError(formatAuthError(redirErr));
          return true;
        }
      }
      if (err?.code !== 'auth/popup-closed-by-user') {
        if (signOutOnFailure) {
          await signOut(auth);
        }
        setAuthError(formatAuthError(err));
      }
      return true;
    }
  }

  async function handleGoogleSignIn(forceSelectAccount = false) {
    if (!auth || signingIn) return;
    setSigningIn(true);
    setAuthError('');
    const useHint = !forceSelectAccount && rememberMe && Boolean(rememberedEmail);
    const finished = await signInWithGoogleProvider({
      loginHint: useHint ? rememberedEmail : '',
      forceSelectAccount: !useHint,
    });
    if (finished) {
      setSigningIn(false);
    }
  }

  async function handleSwitchAccount() {
    if (!auth) return;
    setAuthError('');
    await signInWithGoogleProvider(
      { forceSelectAccount: true },
      { signOutOnFailure: true }
    );
  }

  async function handleSignOut() {
    if (!auth) return;
    sessionStorage.removeItem(REDIRECT_FLAG);
    writeRememberedEmail('');
    setRememberedEmail('');
    setAuthError('');
    await signOut(auth);
  }

  if (!isFirebaseConfigured) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-dairy-600 text-white">
              <Cloud className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">
                Finish 1-Time Firebase Setup
              </h1>
              <p className="text-xs text-slate-500">
                Connect your free Firebase project so your Milk Register saves under your Gmail forever.
              </p>
            </div>
          </div>

          <ol className="space-y-2.5 text-sm text-slate-700 list-decimal list-inside">
            <li>
              Go to{' '}
              <a
                href="https://console.firebase.google.com"
                target="_blank"
                rel="noreferrer"
                className="text-dairy-700 font-semibold underline"
              >
                console.firebase.google.com
              </a>{' '}
              and create a free project (Spark plan).
            </li>
            <li>
              Open <strong>Authentication → Sign-in method</strong> and enable <strong>Google</strong>. Also add your domain (<code>{window.location.hostname}</code>) under <strong>Authentication → Settings → Authorized domains</strong>.
            </li>
            <li>
              Open <strong>Firestore Database → Create database</strong> (Production mode) and publish the rules from <code>deploy/firestore.rules</code>.
            </li>
            <li>
              Register a <strong>Web App (&lt;/&gt;)</strong> in Project Settings, add these 6 keys in <strong>Vercel → Settings → Environment Variables</strong>, and click <strong>Redeploy</strong>:
              <div className="mt-2 bg-slate-900 text-emerald-300 rounded-xl p-3 text-xs font-mono space-y-0.5 overflow-x-auto">
                <div>VITE_FIREBASE_API_KEY</div>
                <div>VITE_FIREBASE_AUTH_DOMAIN</div>
                <div>VITE_FIREBASE_PROJECT_ID</div>
                <div>VITE_FIREBASE_STORAGE_BUCKET</div>
                <div>VITE_FIREBASE_MESSAGING_SENDER_ID</div>
                <div>VITE_FIREBASE_APP_ID</div>
              </div>
            </li>
          </ol>
        </div>
      </div>
    );
  }

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-dairy-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600">Loading your Milk Register...</p>
        </div>
      </div>
    );
  }

  if (user) {
    return (
      <OwnerDashboard
        key={user.uid}
        user={user}
        onSwitchAccount={handleSwitchAccount}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-dairy-50 via-white to-slate-50 flex items-center justify-center p-4">
      <div className="max-w-sm w-full bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-7 space-y-5 text-center animate-card">
        <div className="w-14 h-14 rounded-2xl bg-dairy-600 text-white flex items-center justify-center mx-auto shadow-sm">
          <Milk className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold text-slate-900">My Milk Business</h1>
          <p className="text-xs text-slate-500">
            Daily Cow Milk, Buffalo Milk, Cow Ghee & Buffalo Ghee Register
          </p>
        </div>

        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-left text-xs text-emerald-900 space-y-1">
          <div className="flex items-center gap-1.5 font-bold">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            Saved Under Your Gmail Forever
          </div>
          <p className="text-emerald-800">
            Sign in with Google once. Your customers and daily entries stay synced in Google Cloud—resume anytime on any phone, even a year later.
          </p>
        </div>

        {authError && (
          <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2.5 font-medium text-left">
            {authError}
          </div>
        )}

        <label
          htmlFor="remember-me"
          className="flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left cursor-pointer hover:bg-slate-100/80 transition select-none"
        >
          <input
            id="remember-me"
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => handleRememberMeChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-dairy-600 focus:ring-dairy-500 cursor-pointer accent-emerald-700"
          />
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-slate-800">Remember me on Chrome</div>
            <p className="text-[11px] text-slate-500 leading-snug">
              Keep me signed in automatically on this browser so it does not ask every day.
            </p>
          </div>
        </label>

        <button
          type="button"
          disabled={signingIn}
          onClick={() => handleGoogleSignIn(false)}
          className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow-sm transition disabled:opacity-50"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24">
            <path
              fill="#EA4335"
              d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.5 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
            />
          </svg>
          {signingIn
            ? 'Opening Google...'
            : rememberedEmail
            ? `Continue as ${rememberedEmail}`
            : 'Continue with Google'}
        </button>

        {rememberedEmail ? (
          <button
            type="button"
            disabled={signingIn}
            onClick={() => handleGoogleSignIn(true)}
            className="text-xs font-semibold text-dairy-700 hover:text-dairy-800 underline"
          >
            Use a different Gmail account
          </button>
        ) : (
          <p className="text-[11px] text-slate-400">
            You can pick any Gmail account in the Google screen to open or switch registers.
          </p>
        )}
      </div>
    </div>
  );
}
