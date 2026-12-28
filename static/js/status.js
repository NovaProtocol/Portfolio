/* Project status indicators.
   =========================
   The cards and detail pages render one `.status-indicator[data-slug]` per
   project with a live URL. This script asks the app for its cached snapshot on
   load and every 30 seconds, then paints each indicator: amber while checking,
   green with the measured latency when online, red with `Offline` otherwise.
   The endpoint owns the URL list, so the page never probes an arbitrary URL. */
(function () {
  "use strict";

  var ENDPOINT = "/projects/status";
  var REFRESH_MS = 30000;
  var COLORS = {
    online: "#4ade80",
    offline: "#f87171",
    checking: "#fbbf24",
  };
  var indicators = document.querySelectorAll(".status-indicator[data-slug]");
  if (!indicators.length) return;

  function paint(indicator, state, text, label) {
    var dot = indicator.querySelector(".status-dot");
    var textNode = indicator.querySelector(".status-text");
    if (dot) dot.style.background = COLORS[state];
    if (textNode) textNode.textContent = text;
    indicator.setAttribute("title", label);
    indicator.setAttribute("aria-label", label);
  }

  function paintAll(state, text, label) {
    for (var i = 0; i < indicators.length; i++) {
      paint(indicators[i], state, text, label);
    }
  }

  function describe(entry) {
    var checked = entry.checked_at ? ", checked " + entry.checked_at : "";
    if (entry.online) {
      var ms = Math.max(0, Math.round(Number(entry.latency_ms) || 0));
      var code = entry.status_code != null ? " (HTTP " + entry.status_code + ")" : "";
      return {
        state: "online",
        text: ms + " ms",
        label: "Online: " + ms + " ms" + code + checked,
      };
    }
    return {
      state: "offline",
      text: "Offline",
      label: "Offline" + checked,
    };
  }

  var pending = false;

  function refresh() {
    if (pending) return;
    pending = true;
    paintAll("checking", "...", "Checking status");
    fetch(ENDPOINT, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    })
      .then(function (response) {
        if (!response.ok) throw new Error("status " + response.status);
        return response.json();
      })
      .then(function (data) {
        var bySlug = {};
        if (Array.isArray(data)) {
          for (var i = 0; i < data.length; i++) {
            if (data[i] && data[i].slug) bySlug[data[i].slug] = data[i];
          }
        }
        for (var j = 0; j < indicators.length; j++) {
          var indicator = indicators[j];
          var entry = bySlug[indicator.getAttribute("data-slug")];
          if (!entry) {
            paint(indicator, "offline", "Offline", "Status unavailable: no probe result");
            continue;
          }
          var described = describe(entry);
          paint(indicator, described.state, described.text, described.label);
        }
      })
      .catch(function () {
        paintAll("offline", "Offline", "Status unavailable: could not load project status");
      })
      .finally(function () {
        pending = false;
      });
  }

  refresh();
  setInterval(refresh, REFRESH_MS);
})();
