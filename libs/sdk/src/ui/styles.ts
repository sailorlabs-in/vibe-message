/**
 * One shared stylesheet, injected once as <style id="vm-styles">. Every class is `vm-` prefixed.
 * Override the accent with `--vm-accent` (and `--vm-accent-text` for links in dark mode) on any ancestor.
 */
const DARK =
  '--vm-bg:#1b1e25;--vm-fg:#eef0f4;--vm-muted:#a3aab7;--vm-line:rgba(255,255,255,.1);' +
  '--vm-line-2:rgba(255,255,255,.24);--vm-hover:rgba(255,255,255,.06);--vm-err:#ff8f7a;' +
  '--vm-link:var(--vm-accent-text,#9db1ff);' +
  '--vm-shadow:0 1px 2px rgba(0,0,0,.3),0 18px 40px -10px rgba(0,0,0,.6);';

const CSS = `
.vm-root{--vm-bg:#fff;--vm-fg:#151821;--vm-muted:#5e6573;--vm-line:rgba(21,24,33,.1);--vm-line-2:rgba(21,24,33,.22);--vm-hover:rgba(21,24,33,.05);--vm-err:#c13515;--vm-a:var(--vm-accent,#1F3DB0);--vm-link:var(--vm-accent,#1F3DB0);--vm-shadow:0 1px 2px rgba(16,24,40,.06),0 16px 36px -10px rgba(16,24,40,.22);font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:var(--vm-fg);text-align:left;-webkit-font-smoothing:antialiased;box-sizing:border-box}
.vm-root *,.vm-root *::before,.vm-root *::after{box-sizing:inherit}
.vm-dark{${DARK}}
@media (prefers-color-scheme:dark){.vm-auto{${DARK}}}
.vm-card{background:var(--vm-bg);border:1px solid var(--vm-line);border-radius:12px;box-shadow:var(--vm-shadow)}
.vm-title{margin:0;font-size:15px;font-weight:650;line-height:1.3}
.vm-desc{display:block;margin:2px 0 0;color:var(--vm-muted);font-size:13px}
.vm-btn{appearance:none;border:1px solid var(--vm-line);border-radius:8px;padding:7px 14px;font:inherit;font-weight:600;color:var(--vm-fg);background:transparent;cursor:pointer;transition:background-color .15s,opacity .15s}
.vm-btn:hover{background:var(--vm-hover)}
.vm-btn:disabled{opacity:.55;cursor:default}
.vm-primary{background:var(--vm-a);border-color:transparent;color:#fff}
.vm-primary:hover{background:var(--vm-a);opacity:.9}
.vm-sm{padding:4px 10px;font-size:13px}
.vm-x{position:absolute;top:8px;right:8px;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:8px;background:none;color:var(--vm-muted);cursor:pointer}
.vm-x:hover{background:var(--vm-hover);color:var(--vm-fg)}
.vm-link{border:0;background:none;padding:4px 6px;border-radius:6px;font:inherit;font-size:13px;font-weight:600;color:var(--vm-link);cursor:pointer}
.vm-link:hover{background:var(--vm-hover)}
.vm-link:disabled{opacity:.5;cursor:default}
.vm-root :focus-visible{outline:2px solid var(--vm-a);outline-offset:2px}
.vm-ico{flex:none;width:40px;height:40px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;color:var(--vm-link);background:rgba(31,61,176,.1);background:color-mix(in srgb,var(--vm-a) 14%,transparent);object-fit:cover}
.vm-layer{position:fixed;inset:0;z-index:2147483000;display:flex;justify-content:center;padding:16px;pointer-events:none}
.vm-layer>*{pointer-events:auto}
.vm-flush{padding:0}.vm-top{align-items:flex-start}.vm-bottom{align-items:flex-end}.vm-center{align-items:center}
.vm-modal{pointer-events:auto;background:rgba(10,12,18,.45);animation:vm-fade .18s ease-out}
.vm-ask{position:relative;display:flex;gap:12px;width:100%;max-width:420px;padding:16px 44px 16px 16px;animation:vm-in .2s cubic-bezier(.2,.8,.2,1)}
.vm-bottom .vm-ask,.vm-sheet{animation-name:vm-up}
.vm-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px}
.vm-prefs{padding:16px 18px}
.vm-row{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:12px 0;border-top:1px solid var(--vm-line);margin:0}
.vm-rows{margin-top:10px}
.vm-row label{flex:1;min-width:0;cursor:pointer}
.vm-label{display:block;font-weight:560;overflow-wrap:anywhere}
.vm-switch{appearance:none;-webkit-appearance:none;position:relative;flex:none;width:36px;height:20px;margin:0;border-radius:999px;background:var(--vm-line-2);cursor:pointer;transition:background-color .15s}
.vm-switch::before{content:"";position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.3);transition:transform .15s}
.vm-switch:checked{background:var(--vm-a)}
.vm-switch:checked::before{transform:translateX(16px)}
.vm-switch:disabled{opacity:.5;cursor:default}
.vm-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.vm-pause{display:block}
.vm-status{min-height:18px;margin-top:8px;font-size:13px;color:var(--vm-muted)}
.vm-err{color:var(--vm-err)}
.vm-inbox{position:relative;display:inline-block}
.vm-bell{position:relative;width:40px;height:40px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:10px;background:none;color:inherit;cursor:pointer}
.vm-bell:hover{background:rgba(127,127,127,.12)}
.vm-bell:focus-visible{outline:2px solid var(--vm-accent,#1F3DB0);outline-offset:2px}
.vm-badge{position:absolute;top:3px;right:3px;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:var(--vm-accent,#1F3DB0);color:#fff;font:600 11px/18px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center}
.vm-pop{position:absolute;top:calc(100% + 8px);right:0;z-index:2147483000;width:360px;max-width:calc(100vw - 24px);max-height:min(480px,70vh);display:flex;flex-direction:column;overflow:hidden;transform-origin:top right;animation:vm-in .16s ease-out}
.vm-pop[hidden]{display:none}
.vm-pop.vm-left{right:auto;left:0;transform-origin:top left}
.vm-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 10px 12px 16px;border-bottom:1px solid var(--vm-line)}
.vm-list{list-style:none;margin:0;padding:4px;overflow-y:auto;overscroll-behavior:contain}
.vm-list ul{list-style:none;margin:0;padding:0}
.vm-pop:focus{outline:none}
.vm-item{display:flex;align-items:flex-start;gap:10px;width:100%;padding:10px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.vm-item:hover{background:var(--vm-hover)}
.vm-item .vm-ico{width:32px;height:32px;border-radius:8px}
.vm-body{flex:1;min-width:0}
.vm-item-title{display:block;font-weight:650;overflow-wrap:anywhere}
.vm-read .vm-item-title{font-weight:500}
.vm-text{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:var(--vm-muted);font-size:13px;overflow-wrap:anywhere}
.vm-time{display:block;margin-top:2px;color:var(--vm-muted);font-size:12px}
.vm-dot{flex:none;width:8px;height:8px;margin-top:7px;border-radius:50%;background:var(--vm-link)}
.vm-read .vm-dot{visibility:hidden}
.vm-empty{padding:32px 16px;text-align:center;color:var(--vm-muted)}
.vm-toasts{position:fixed;z-index:2147483001;display:flex;flex-direction:column;gap:8px;width:360px;max-width:calc(100vw - 24px);pointer-events:none}
.vm-tr{top:12px;right:12px}.vm-tl{top:12px;left:12px}.vm-br{bottom:12px;right:12px}.vm-bl{bottom:12px;left:12px}
.vm-toast{position:relative;pointer-events:auto;animation:vm-in .2s cubic-bezier(.2,.8,.2,1)}
.vm-br .vm-toast,.vm-bl .vm-toast{animation-name:vm-up}
.vm-toast-main{display:flex;gap:12px;width:100%;padding:14px 44px 14px 14px;border:0;border-radius:12px;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
.vm-sheet{position:relative;width:100%;max-width:480px;margin:0;padding:20px 20px calc(20px + env(safe-area-inset-bottom));border-radius:16px 16px 0 0}
.vm-steps{list-style:none;margin:14px 0 18px;padding:0}
.vm-steps li{display:flex;align-items:center;gap:12px;padding:8px 0}
.vm-num{flex:none;width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:650;font-size:13px;color:var(--vm-link);background:rgba(31,61,176,.1);background:color-mix(in srgb,var(--vm-a) 14%,transparent)}
.vm-steps svg{vertical-align:-4px;margin:0 2px;color:var(--vm-link)}
.vm-sheet .vm-btn{width:100%}
.vm-out{animation:vm-leave .15s ease-in forwards!important}
@keyframes vm-in{from{opacity:0;transform:translateY(-8px) scale(.98)}}
@keyframes vm-up{from{opacity:0;transform:translateY(12px)}}
@keyframes vm-fade{from{opacity:0}}
@keyframes vm-leave{to{opacity:0}}
@media (prefers-reduced-motion:reduce){.vm-root,.vm-root *{animation:none!important;transition:none!important}}
`;

/** Idempotent; safe to call from every widget. */
export function injectStyles(): void {
  if (typeof document === 'undefined' || document.getElementById('vm-styles')) {
    return;
  }
  const style = document.createElement('style');
  style.id = 'vm-styles';
  style.textContent = CSS.replace(/\n/g, '');
  (document.head || document.documentElement).appendChild(style);
}
