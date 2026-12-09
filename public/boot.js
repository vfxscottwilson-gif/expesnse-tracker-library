/* Runs before first paint: applies the saved theme, density and accent so nothing flashes.
   Kept in its own file so the page needs no inline-script exception in the security policy. */
(function () {
  try {
    var d = document.documentElement;
    var t = localStorage.getItem('lv_theme') || 'system';
    var dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    d.dataset.theme = dark ? 'dark' : 'light';
    d.dataset.density = localStorage.getItem('lv_density') || 'comfortable';
    var vars = localStorage.getItem('lv_accentvars');
    if (vars) d.setAttribute('style', vars);
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = dark ? '#0b0c0e' : '#f4f6f9';
  } catch (e) { /* storage blocked: defaults apply */ }
})();
