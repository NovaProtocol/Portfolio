/* Hero mage + chat panel.
   The hero character idles until the "Talk to this guy" button is pressed. The
   first press turns him annoyed and morphs the stage into the chat panel; each
   send switches him to talking while POST /api/chat is in flight and back to
   annoyed when the answer lands. Only the relative /api/chat route is used and
   replies are inserted as plain text nodes. */
(function () {
  "use strict";

  var MAX_TURNS = 12;
  var MAX_MESSAGES = MAX_TURNS * 2;

  var grid = document.querySelector(".hero-grid");
  var stage = document.getElementById("hero-stage");
  var mageHero = document.getElementById("mage-hero");
  var avatar = document.getElementById("mage-avatar");
  var talkBtn = document.getElementById("talk-to-this-guy");
  var panel = document.getElementById("mage-chat-panel");
  var form = document.getElementById("mage-chat-form");
  var input = document.getElementById("mage-chat-input");
  var sendBtn = document.getElementById("mage-chat-send");
  var messagesEl = document.getElementById("mage-chat-messages");
  var emptyEl = document.getElementById("mage-chat-empty");
  var statusEl = document.getElementById("mage-chat-status");
  var noteEl = document.getElementById("mage-chat-note");
  var arrow = document.getElementById("hero-arrow");
  var arrowPath = document.getElementById("hero-arrow-path");

  if (!grid || !stage || !mageHero || !talkBtn || !panel || !form || !input || !sendBtn || !messagesEl) {
    return;
  }

  /* Clone the inline SVG into the chat header avatar so expressions stay in sync
     without duplicating the markup in the template. */
  if (avatar) {
    var sourceSvg = mageHero.querySelector(".mage-svg");
    if (sourceSvg) {
      var clone = sourceSvg.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      avatar.appendChild(clone);
    }
  }

  var history = [];
  var pending = false;
  var unavailable = false;
  var opened = false;
  var pendingBubble = null;

  function setMageState(next) {
    mageHero.setAttribute("data-state", next);
    if (avatar) avatar.setAttribute("data-state", next);
    stage.setAttribute("data-mage-state", next);
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text || "";
  }

  function setNote(text) {
    if (noteEl) noteEl.textContent = text || "";
  }

  function setPending(value) {
    pending = value;
    stage.classList.toggle("is-pending", value);
    input.disabled = value || unavailable;
    sendBtn.disabled = value || unavailable;
    form.setAttribute("aria-busy", value ? "true" : "false");
  }

  function updateEmpty() {
    if (!emptyEl) return;
    emptyEl.hidden = messagesEl.querySelector(".mage-msg") !== null;
  }

  function trimHistory() {
    if (history.length > MAX_MESSAGES) {
      history = history.slice(-MAX_MESSAGES);
    }
  }

  function trimMessages() {
    var nodes = messagesEl.querySelectorAll(".mage-msg:not(.mage-msg--pending)");
    var extra = nodes.length - MAX_MESSAGES;
    for (var i = 0; i < extra; i += 1) {
      if (nodes[i] && nodes[i].parentNode === messagesEl) messagesEl.removeChild(nodes[i]);
    }
  }

  function appendMessage(role, text) {
    var bubble = document.createElement("div");
    bubble.className = "mage-msg mage-msg--" + role;
    var who = document.createElement("span");
    who.className = "mage-visually-hidden";
    who.textContent = role === "user" ? "You said: " : "Mage said: ";
    bubble.appendChild(who);
    bubble.appendChild(document.createTextNode(text));
    messagesEl.appendChild(bubble);
    updateEmpty();
    trimMessages();
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return bubble;
  }

  function appendPending() {
    var bubble = document.createElement("div");
    bubble.className = "mage-msg mage-msg--assistant mage-msg--pending";
    bubble.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 3; i += 1) {
      var dot = document.createElement("span");
      dot.className = "mage-msg__dot";
      bubble.appendChild(dot);
    }
    messagesEl.appendChild(bubble);
    updateEmpty();
    messagesEl.scrollTop = messagesEl.scrollHeight;
    return bubble;
  }

  function removeNode(node) {
    if (node && node.parentNode === messagesEl) messagesEl.removeChild(node);
    updateEmpty();
  }

  function openChat() {
    if (!opened) {
      opened = true;
      setMageState("annoyed");
      panel.hidden = false;
      void panel.offsetWidth;
      stage.classList.add("is-chat");
      grid.classList.add("is-chat");
      talkBtn.setAttribute("aria-expanded", "true");
    }
    window.setTimeout(function () {
      if (unavailable) {
        talkBtn.focus();
      } else {
        input.focus();
      }
    }, 60);
  }

  talkBtn.addEventListener("click", openChat);

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (pending || unavailable) return;
    var text = input.value.trim();
    if (!text) {
      input.focus();
      return;
    }

    var priorValue = input.value;
    input.value = "";
    setNote("");
    setMageState("talking");
    setPending(true);
    setStatus("Thinking\u2026");

    var userBubble = appendMessage("user", text);
    history.push({ role: "user", content: text });
    trimHistory();
    pendingBubble = appendPending();

    fetch("/api/chat", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ messages: history.slice() })
    })
      .then(function (response) {
        if (response.status === 503 || response.status === 404) {
          var unavailableError = new Error("chat unavailable");
          unavailableError.unavailable = true;
          throw unavailableError;
        }
        if (!response.ok) {
          throw new Error("chat request failed");
        }
        return response.json();
      })
      .then(function (data) {
        if (!data || data.ok !== true || typeof data.reply !== "string" || !data.reply.trim()) {
          throw new Error("chat reply malformed");
        }
        var reply = data.reply.trim();
        if (pendingBubble && pendingBubble.parentNode === messagesEl) {
          messagesEl.removeChild(pendingBubble);
        }
        pendingBubble = null;
        appendMessage("assistant", reply);
        history.push({ role: "assistant", content: reply });
        trimHistory();
        setStatus("");
        setNote("");
        setPending(false);
        setMageState("annoyed");
      })
      .catch(function (error) {
        if (history.length && history[history.length - 1].role === "user" &&
            history[history.length - 1].content === text) {
          history.pop();
        }
        removeNode(userBubble);
        if (pendingBubble) {
          removeNode(pendingBubble);
          pendingBubble = null;
        }
        if (error && error.unavailable) {
          unavailable = true;
          panel.classList.add("is-unavailable");
          input.placeholder = "Chat unavailable";
          input.value = "";
          setPending(false);
          setStatus("Chat unavailable");
          setNote("Chat isn't set up right now. Please use the contact links instead.");
        } else {
          input.value = priorValue;
          setPending(false);
          setStatus("");
          setNote("Couldn't send that message. Please try again.");
        }
        setMageState("annoyed");
      });
  });

  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      if (typeof form.requestSubmit === "function") {
        form.requestSubmit();
      } else {
        form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      }
    }
  });

  input.addEventListener("input", function () {
    if (!unavailable && noteEl && noteEl.textContent) setNote("");
  });

  /* Arrow from the Talk button to the character. Recompute when layout changes. */
  function drawArrow() {
    if (!arrow || !arrowPath) return;
    if (grid.classList.contains("is-chat")) return;
    var gr = grid.getBoundingClientRect();
    if (!gr.width || !gr.height) return;
    arrow.setAttribute("viewBox", "0 0 " + gr.width + " " + gr.height);

    var b = talkBtn.getBoundingClientRect();
    var m = mageHero.getBoundingClientRect();
    if (!b.width || !m.width) return;

    var sx, sy, ex, ey, c1x, c1y, c2x, c2y;
    var bx = b.left - gr.left;
    var by = b.top - gr.top;
    var mx = m.left - gr.left;
    var my = m.top - gr.top;

    if (m.left - b.right > 24) {
      sx = bx + b.width + 8;
      sy = by + b.height * 0.45;
      ex = mx + m.width * 0.08;
      ey = my + m.height * 0.45;
      var arch = Math.max(22, Math.min(54, (ex - sx) * 0.16));
      c1x = sx + (ex - sx) * 0.45;
      c1y = sy - arch;
      c2x = ex - (ex - sx) * 0.25;
      c2y = ey - arch * 0.75;
    } else {
      sx = bx + b.width * 0.2;
      sy = by + b.height + 8;
      ex = mx + m.width * 0.1;
      ey = my + m.height * 0.38;
      c1x = sx - 18;
      c1y = sy + (ey - sy) * 0.3;
      c2x = ex - 25;
      c2y = ey - 30;
    }

    arrowPath.setAttribute(
      "d",
      "M" + sx.toFixed(1) + " " + sy.toFixed(1) +
      " C" + c1x.toFixed(1) + " " + c1y.toFixed(1) +
      "," + c2x.toFixed(1) + " " + c2y.toFixed(1) +
      "," + ex.toFixed(1) + " " + ey.toFixed(1)
    );
    arrow.classList.add("is-ready");
  }

  var arrowQueued = false;
  function queueArrow() {
    if (arrowQueued) return;
    arrowQueued = true;
    window.requestAnimationFrame(function () {
      arrowQueued = false;
      drawArrow();
    });
  }

  window.addEventListener("resize", queueArrow);
  window.addEventListener("load", queueArrow);
  if (typeof ResizeObserver === "function") {
    new ResizeObserver(queueArrow).observe(grid);
  }
  queueArrow();
})();
