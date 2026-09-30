import React, { useEffect, useRef, useState } from "react";

/**
 * Language switcher — drives the hidden Google Website Translator widget
 * (mounted once in index.html) to actually translate the live page, rather
 * than maintaining a parallel i18n string catalog. The trigger button and
 * dropdown are entirely custom; Google's own banner/UI is suppressed via
 * CSS (see index.css) so only this control is visible.
 */

interface Lang { code: string; label: string; native: string }

// Official Indian languages Google Translate supports, alphabetical by
// English name (matches the reference dropdown's ordering).
const LANGUAGES: Lang[] = [
  { code: "en", label: "English", native: "Default" },
  { code: "as", label: "Assamese", native: "অসমীয়া" },
  { code: "bn", label: "Bengali", native: "বাংলা" },
  { code: "gu", label: "Gujarati", native: "ગુજરાતી" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "kn", label: "Kannada", native: "ಕನ್ನಡ" },
  { code: "gom", label: "Konkani", native: "कोंकणी" },
  { code: "mai", label: "Maithili", native: "मैथिली" },
  { code: "ml", label: "Malayalam", native: "മലയാളം" },
  { code: "mni-Mtei", label: "Manipuri", native: "মৈতৈলোন্" },
  { code: "mr", label: "Marathi", native: "मराठी" },
  { code: "ne", label: "Nepali", native: "नेपाली" },
  { code: "or", label: "Odia", native: "ଓଡ଼ିଆ" },
  { code: "pa", label: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "sa", label: "Sanskrit", native: "संस्कृत" },
  { code: "sd", label: "Sindhi", native: "سنڌي" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
  { code: "te", label: "Telugu", native: "తెలుగు" },
  { code: "ur", label: "Urdu", native: "اردو" },
];

/**
 * Driving Google's hidden <select class="goog-te-combo"> directly (setting
 * .value + dispatching a synthetic 'change' event) does NOT trigger real
 * translation on current Google widget builds — confirmed via network
 * inspection: zero requests fire to Google's translate backend after the
 * dispatch. Google's own click handling on that control relies on a native,
 * trusted browser event, which `new Event('change')` is not. The only
 * reliable trigger is the `googtrans` cookie Google's script reads on page
 * load, so every language change goes through a cookie-set + reload.
 */
function applyLanguage(code: string): void {
  if (code === "en") {
    // Expire the cookie outright rather than setting it to an empty value —
    // Google's script otherwise treats a present-but-empty cookie the same
    // as a stale translated value on some builds.
    const expire = "expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/";
    document.cookie = `googtrans=; ${expire}`;
    document.cookie = `googtrans=; domain=.${window.location.hostname}; ${expire}`;
  } else {
    const value = `/en/${code}`;
    document.cookie = `googtrans=${value}; path=/`;
    document.cookie = `googtrans=${value}; domain=.${window.location.hostname}; path=/`;
  }
  window.location.reload();
}

/** Reads the `googtrans` cookie (set by setViaCookieReload) so the dropdown
 *  shows the correct selection after a reload-based language change. */
function currentLanguageFromCookie(): string {
  const match = document.cookie.match(/googtrans=\/en\/([a-zA-Z-]+)/);
  return match ? match[1] : "en";
}

export const LanguageSwitcher: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string>(currentLanguageFromCookie);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const select = (code: string) => {
    setCurrent(code);
    setOpen(false);
    applyLanguage(code);
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Change language"
        className="notranslate flex items-center h-9 rounded-md border border-[var(--border)] bg-[var(--surface)] overflow-hidden hover:border-[var(--blue)] transition-colors cursor-pointer"
      >
        <span className="w-7 h-9 grid place-items-center text-[var(--navy)] text-[13px] font-semibold">अ</span>
        <span className="w-px h-4 bg-[var(--border-strong)]" />
        <span className="w-7 h-9 grid place-items-center text-[var(--navy)] text-[13px] font-semibold">A</span>
      </button>
      {open && (
        <div className="notranslate absolute right-0 top-full pt-2 w-56 z-50" style={{ animation: "oris-fade-in 120ms ease-out" }}>
          <div className="bg-white border border-[var(--border)] rounded-md shadow-[0_16px_40px_rgba(16,32,58,0.14)] overflow-hidden max-h-80 overflow-y-auto">
            <div className="px-4 py-2.5 border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-eyebrow text-[var(--text-faint)] sticky top-0 bg-white">
              Select Language
            </div>
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                onClick={() => select(l.code)}
                className={
                  "w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left text-[13px] transition-colors border-b border-[var(--border)] last:border-b-0 cursor-pointer " +
                  (l.code === current ? "bg-[var(--surface-2)] text-[var(--blue)] font-semibold" : "text-[var(--text)] hover:bg-[var(--surface-2)]")
                }
              >
                <span>{l.label}</span>
                <span className="text-[var(--text-faint)]">{l.native}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
