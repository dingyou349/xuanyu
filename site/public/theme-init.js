(function () {
  try {
    var mode = window.localStorage.getItem("xuanyu-site-theme");
    if (mode !== "ink" && mode !== "paper" && mode !== "snow") {
      var webTheme = window.localStorage.getItem("xuanyu-theme");
      var webTone = window.localStorage.getItem("xuanyu.paper.tone");
      if (webTheme === "paper" || webTheme === "suxue" || webTheme === "moonlit") {
        mode = webTone === "snow" ? "snow" : "paper";
      } else {
        mode = "ink";
      }
    }
    var root = document.documentElement;
    var icons = document.querySelectorAll("link[data-xuanyu-icon-scheme]");
    var isLight = mode === "paper" || mode === "snow";
    var scheme = isLight ? "light" : "dark";
    root.setAttribute("data-theme", isLight ? "paper" : "ink");
    if (mode === "snow") {
      root.setAttribute("data-xuanyu-tone", "snow");
    } else if (mode === "paper") {
      root.setAttribute("data-xuanyu-tone", "xuan");
    } else {
      root.removeAttribute("data-xuanyu-tone");
    }
    root.style.colorScheme = scheme;
    var colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) colorSchemeMeta.setAttribute("content", scheme);
    var themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute("content", mode === "snow" ? "#F3F4F7" : mode === "paper" ? "#F6F1E7" : "#0B0A09");
    }
    for (var j = 0; j < icons.length; j++) {
      var match = icons[j].getAttribute("data-xuanyu-icon-scheme") === scheme;
      icons[j].setAttribute("media", match ? "all" : "not all");
    }
  } catch (_) {
    /* Storage unavailable in hardened browsers; default ink theme from HTML applies. */
  }
})();
