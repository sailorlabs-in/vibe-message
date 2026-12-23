export const THEME_STORAGE_KEY = 'vibe-demo-theme';

export type Theme = 'light' | 'dark';

/** Runs in <head> before paint: saved choice first, then the system preference. */
export const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.classList.toggle('dark',t==='dark')}catch(e){}})();`;
