/* Home showcase category tabs. The panels are all rendered in the markup so
   they read without JavaScript; this script hides the inactive ones, switches
   panels on click and supports arrow, Home and End keys on the tab list. */
(function () {
    "use strict";

    var root = document.querySelector("[data-showcase-tabs]");
    if (!root) return;

    var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
    var panels = Array.prototype.slice.call(root.querySelectorAll("[data-showcase-panel]"));
    if (!tabs.length || !panels.length) return;

    function activate(tab, moveFocus) {
        tabs.forEach(function (item) {
            var selected = item === tab;
            item.setAttribute("aria-selected", selected ? "true" : "false");
            item.setAttribute("tabindex", selected ? "0" : "-1");
            item.classList.toggle("is-active", selected);
            if (selected && moveFocus) item.focus();
        });
        panels.forEach(function (panel) {
            var selected = panel.id === tab.getAttribute("aria-controls");
            panel.hidden = !selected;
            panel.classList.toggle("is-active", selected);
        });
    }

    tabs.forEach(function (tab, index) {
        tab.addEventListener("click", function () {
            activate(tab, false);
        });
        tab.addEventListener("keydown", function (event) {
            var next = null;
            if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                next = tabs[(index + 1) % tabs.length];
            } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                next = tabs[(index - 1 + tabs.length) % tabs.length];
            } else if (event.key === "Home") {
                next = tabs[0];
            } else if (event.key === "End") {
                next = tabs[tabs.length - 1];
            }
            if (next) {
                event.preventDefault();
                activate(next, true);
            }
        });
    });

    var selected = tabs.filter(function (tab) {
        return tab.getAttribute("aria-selected") === "true";
    })[0] || tabs[0];
    activate(selected, false);
})();
