(function () {
  try {
    // 外观模式：light / dark / system，默认跟随系统。
    var queryTheme = null;
    try {
      queryTheme = new URLSearchParams(window.location.search).get("theme");
    } catch (e0) {}
    var mode = null;
    try {
      mode = localStorage.getItem("xuanyu.appearance.mode");
    } catch (e1) {}
    var prefersDark = false;
    try {
      prefersDark = Boolean(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
    } catch (e2) {}
    var theme = prefersDark ? "ink" : "paper";
    if (queryTheme === "dark" || queryTheme === "ink") {
      theme = "ink";
    } else if (queryTheme === "light" || queryTheme === "paper" || queryTheme === "snow" || queryTheme === "xuan") {
      theme = "paper";
    } else if (mode === "dark") {
      theme = "ink";
    } else if (mode === "light") {
      theme = "paper";
    }
    var scheme = theme === "paper" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-horosa-appearance", scheme);
    document.documentElement.removeAttribute("data-xuanyu-tone");
    document.documentElement.style.colorScheme = scheme;
    var validAccents = { claude: 1, "ios-blue": 1, pine: 1, indigo: 1, cinnabar: 1, amber: 1, rose: 1, graphite: 1, solar: 1 };
    var queryAccent = null;
    try {
      queryAccent = new URLSearchParams(window.location.search).get("accent");
    } catch (e5) {}
    var storedAccent = null;
    try {
      storedAccent = localStorage.getItem("xuanyu.accent.color");
    } catch (e6) {}
    var resolvedAccent =
      queryAccent && validAccents[queryAccent]
        ? queryAccent
        : storedAccent && validAccents[storedAccent]
          ? storedAccent
          : "claude";
    document.documentElement.setAttribute("data-accent", resolvedAccent);
    var frostRaw = null;
    try {
      frostRaw = localStorage.getItem("xuanyu.glass.frost");
    } catch (e4) {}
    var frostNum = frostRaw !== null && frostRaw !== "" ? Math.max(0, Math.min(100, Number(frostRaw))) : 32;
    if (!isNaN(frostNum)) {
      document.documentElement.style.setProperty("--xy-glass-frost", (frostNum / 100).toFixed(2));
      document.documentElement.style.setProperty("--xy-glass-blur", (8 + (frostNum / 100) * 24).toFixed(1) + "px");
    }
    var colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeMeta) colorSchemeMeta.setAttribute("content", scheme);
    var themeColorMeta = document.querySelector('meta[name="theme-color"]');
    if (themeColorMeta) {
      themeColorMeta.setAttribute("content", theme === "paper" ? "#F2F2F7" : "#000000");
    }
    var readingScale = null;
    try {
      readingScale = localStorage.getItem("xuanyu.reading.scale");
    } catch (e3) {}
    if (readingScale === "comfortable" || readingScale === "large") {
      document.documentElement.setAttribute("data-reading-scale", readingScale);
    } else {
      document.documentElement.removeAttribute("data-reading-scale");
    }
    var icons = document.querySelectorAll("link[data-xuanyu-icon-scheme]");
    for (var i = 0; i < icons.length; i++) {
      var match = icons[i].getAttribute("data-xuanyu-icon-scheme") === scheme;
      icons[i].setAttribute("media", match ? "all" : "not all");
    }
  } catch (e) {}
})();
