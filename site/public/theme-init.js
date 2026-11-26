(function () {
  try {
    var mode = window.localStorage.getItem("horosa-site-theme");
    if (mode === "ink" || mode === "paper") {
      var scheme = mode === "ink" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", mode);
      document.documentElement.style.colorScheme = scheme;
      var icons = document.querySelectorAll("link[data-horosa-icon-scheme]");
      for (var i = 0; i < icons.length; i++) {
        var match = icons[i].getAttribute("data-horosa-icon-scheme") === scheme;
        icons[i].setAttribute("media", match ? "all" : "not all");
      }
    }
  } catch (_) {
    /* Storage can be unavailable in hardened browsers; system preference still applies. */
  }
})();
