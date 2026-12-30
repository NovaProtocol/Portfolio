/* Hero Nova character + chat panel.
   The chibi Nova sits semi outside the original typing code box in front of
   it. The "Talk to this guy" button opens the chat panel at the exact same
   rect as the code box and changes its own label to "Nvm, get back to work".
   Clicking that button again, or clicking Nova himself, closes the chat, puts
   the label back to "Talk to this guy" and returns Nova to typing. The panel
   header copies the code box header and current filename; its body is a
   messenger-style thread. Each send
   switches him to talking while POST /api/chat is in flight and back to
   annoyed when the answer lands (or typing if the chat was dismissed
   meanwhile). Only the relative /api/chat route is used; replies are rendered
   as sanitized Markdown DOM built with createElement/createTextNode, never by
   assigning HTML strings, so raw HTML in a reply stays visible text except
   <br> tags, which become line breaks. */
(function () {
  "use strict";

  var MAX_TURNS = 12;
  var MAX_MESSAGES = MAX_TURNS * 2;
  var TALK_LABEL = "Talk to this guy";
  var DISMISS_LABEL = "Nvm, get back to work";

  var grid = document.querySelector(".hero-grid");
  var stage = document.getElementById("hero-stage");
  var codeWindow = document.getElementById("code-window");
  var mageHero = document.getElementById("mage-hero");
  var fileName = document.getElementById("file-name");
  var chatTitle = document.getElementById("mage-chat-title");
  var talkBtn = document.getElementById("talk-to-this-guy");
  var talkLabel = document.getElementById("talk-to-this-guy-label");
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
  var arrowHead = document.getElementById("hero-arrow-head");

  if (!grid || !stage || !mageHero || !talkBtn || !panel || !form || !input || !sendBtn || !messagesEl) {
    return;
  }

  var history = [];
  var pending = false;
  var unavailable = false;
  var opened = false;
  var pendingBubble = null;

  function setMageState(next) {
    var state = next === "idle" ? "typing" : next;
    mageHero.setAttribute("data-s", state);
    stage.setAttribute("data-mage-state", state);
  }

  function setTalkLabel(text) {
    if (talkLabel) talkLabel.textContent = text;
    else talkBtn.textContent = text;
  }

  function closeChat() {
    if (!opened) return;
    opened = false;
    panel.hidden = true;
    stage.classList.remove("is-chat");
    grid.classList.remove("is-chat");
    stage.style.height = "";
    talkBtn.setAttribute("aria-expanded", "false");
    setTalkLabel(TALK_LABEL);
  }

  mageHero.addEventListener("click", function () {
    closeChat();
    setMageState("typing");
  });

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

  /* Split a Markdown table row into trimmed cells, ignoring outer pipes. */
  function splitTableRow(line) {
    var trimmed = String(line).trim();
    if (trimmed.charAt(0) === "|") trimmed = trimmed.slice(1);
    if (trimmed.charAt(trimmed.length - 1) === "|") trimmed = trimmed.slice(0, -1);
    return trimmed.split("|").map(function (cell) {
      return cell.trim();
    });
  }

  function isTableSeparator(line) {
    if (!line || line.indexOf("|") === -1) return false;
    var cells = splitTableRow(line);
    if (!cells.length) return false;
    for (var k = 0; k < cells.length; k += 1) {
      if (!/^:?-{3,}:?$/.test(cells[k])) return false;
    }
    return true;
  }

  function tableAlignments(line) {
    return splitTableRow(line).map(function (cell) {
      var left = cell.charAt(0) === ":";
      var right = cell.charAt(cell.length - 1) === ":";
      if (left && right) return "center";
      if (right) return "right";
      return "";
    });
  }

  /* Safe Markdown rendering into DOM nodes. Only http(s) and mailto links
     become anchors; raw HTML other than <br> is never interpreted because
     every leaf uses a text node. */
  function appendInline(parent, text) {
    var pattern = /`([^`\n]+)`|\[([^\]\n]+)\]\(((?:[^()\n]|\([^()\n]*\))+)\)|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\n]+)\*|_([^_\n]+)_|<br\s*\/?>/gi;
    var last = 0;
    var match;
    while ((match = pattern.exec(text))) {
      if (match.index > last) {
        parent.appendChild(document.createTextNode(text.slice(last, match.index)));
      }
      if (match[1] !== undefined) {
        var code = document.createElement("code");
        code.textContent = match[1];
        parent.appendChild(code);
      } else if (match[2] !== undefined) {
        var label = match[2];
        var url = match[3].trim();
        if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url)) {
          var link = document.createElement("a");
          link.href = url;
          link.textContent = label;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          parent.appendChild(link);
        } else {
          parent.appendChild(document.createTextNode(label));
        }
      } else if (match[4] !== undefined || match[5] !== undefined) {
        var strong = document.createElement("strong");
        appendInline(strong, match[4] !== undefined ? match[4] : match[5]);
        parent.appendChild(strong);
      } else if (match[6] !== undefined || match[7] !== undefined) {
        var em = document.createElement("em");
        appendInline(em, match[6] !== undefined ? match[6] : match[7]);
        parent.appendChild(em);
      } else {
        parent.appendChild(document.createElement("br"));
      }
      last = pattern.lastIndex;
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function renderMarkdown(parent, text) {
    var lines = String(text).replace(/\r\n?/g, "\n").split("\n");
    var index = 0;
    var paragraph = [];
    var list = null;
    var listTag = "";
    function closeList() {
      list = null;
      listTag = "";
    }
    function flushParagraph() {
      if (!paragraph.length) return;
      var p = document.createElement("p");
      for (var j = 0; j < paragraph.length; j += 1) {
        if (j > 0) p.appendChild(document.createElement("br"));
        appendInline(p, paragraph[j]);
      }
      parent.appendChild(p);
      paragraph = [];
    }
    while (index < lines.length) {
      var line = lines[index];
      if (/^\s*```/.test(line)) {
        flushParagraph();
        closeList();
        var codeLines = [];
        index += 1;
        while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) {
          codeLines.push(lines[index]);
          index += 1;
        }
        if (index < lines.length) index += 1;
        var pre = document.createElement("pre");
        var block = document.createElement("code");
        block.textContent = codeLines.join("\n");
        pre.appendChild(block);
        parent.appendChild(pre);
        continue;
      }
      if (!line.trim()) {
        flushParagraph();
        closeList();
        index += 1;
        continue;
      }
      if (/^\s{0,3}(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/.test(line)) {
        flushParagraph();
        closeList();
        parent.appendChild(document.createElement("hr"));
        index += 1;
        continue;
      }
      if (line.indexOf("|") !== -1 && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
        flushParagraph();
        closeList();
        var headers = splitTableRow(line);
        var aligns = tableAlignments(lines[index + 1]);
        var tableWrap = document.createElement("div");
        tableWrap.className = "mage-msg__table-wrap";
        var table = document.createElement("table");
        table.className = "mage-msg__table";
        var thead = document.createElement("thead");
        var headRow = document.createElement("tr");
        headers.forEach(function (cell, col) {
          var th = document.createElement("th");
          if (aligns[col]) th.style.textAlign = aligns[col];
          appendInline(th, cell);
          headRow.appendChild(th);
        });
        thead.appendChild(headRow);
        table.appendChild(thead);
        var tbody = document.createElement("tbody");
        index += 2;
        while (index < lines.length && lines[index].trim() && lines[index].indexOf("|") !== -1) {
          if (isTableSeparator(lines[index])) {
            index += 1;
            continue;
          }
          var cells = splitTableRow(lines[index]);
          var row = document.createElement("tr");
          for (var col = 0; col < headers.length; col += 1) {
            var td = document.createElement("td");
            if (aligns[col]) td.style.textAlign = aligns[col];
            appendInline(td, cells[col] !== undefined ? cells[col] : "");
            row.appendChild(td);
          }
          tbody.appendChild(row);
          index += 1;
        }
        table.appendChild(tbody);
        tableWrap.appendChild(table);
        parent.appendChild(tableWrap);
        continue;
      }
      var bullet = line.match(/^\s{0,3}[-*+]\s+(.*)$/);
      var numbered = line.match(/^\s{0,3}\d+[.)]\s+(.*)$/);
      if (bullet || numbered) {
        flushParagraph();
        var tag = bullet ? "ul" : "ol";
        if (!list || listTag !== tag) {
          list = document.createElement(tag);
          listTag = tag;
          parent.appendChild(list);
        }
        var item = document.createElement("li");
        appendInline(item, bullet ? bullet[1] : numbered[1]);
        list.appendChild(item);
        index += 1;
        continue;
      }
      var heading = line.match(/^\s{0,3}#{1,6}\s+(.*)$/);
      if (heading) {
        flushParagraph();
        closeList();
        var head = document.createElement("p");
        head.className = "mage-msg__heading";
        appendInline(head, heading[1]);
        parent.appendChild(head);
        index += 1;
        continue;
      }
      var quote = line.match(/^\s{0,3}>\s?(.*)$/);
      if (quote) {
        flushParagraph();
        closeList();
        var blockquote = document.createElement("blockquote");
        appendInline(blockquote, quote[1]);
        parent.appendChild(blockquote);
        index += 1;
        continue;
      }
      closeList();
      paragraph.push(line);
      index += 1;
    }
    flushParagraph();
  }

  function appendMessage(role, text) {
    var bubble = document.createElement("div");
    bubble.className = "mage-msg mage-msg--" + role;
    var who = document.createElement("span");
    who.className = "mage-visually-hidden";
    who.textContent = role === "user" ? "You said: " : "Nova said: ";
    bubble.appendChild(who);
    if (role === "assistant") {
      renderMarkdown(bubble, text);
    } else {
      bubble.appendChild(document.createTextNode(text));
    }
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
      setTalkLabel(DISMISS_LABEL);
      if (chatTitle && fileName) chatTitle.textContent = fileName.textContent;
      /* Lock the stage to the code box's current box so the chat panel matches
         it exactly and the hidden demo cannot resize the panel afterwards. */
      if (codeWindow) {
        stage.style.height = codeWindow.getBoundingClientRect().height + "px";
      }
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

  talkBtn.addEventListener("click", function () {
    if (opened) {
      closeChat();
      setMageState("typing");
      return;
    }
    openChat();
  });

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
        setMageState(opened ? "annoyed" : "typing");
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
        setMageState(opened ? "annoyed" : "typing");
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

  /* Hand-drawn arrow helpers: sample the curved base path, add a small
     deterministic wobble and turn the points into smooth cubic segments;
     the arrowhead is two slightly uneven curved pen strokes. */
  function sketchCurve(segments, amplitude) {
    var pts = [];
    var steps = 12;
    var index = 0;
    for (var s = 0; s < segments.length; s += 1) {
      var seg = segments[s];
      var first = s === 0 ? 0 : 1;
      for (var i = first; i <= steps; i += 1) {
        var t = i / steps;
        var u = 1 - t;
        var x = u * u * u * seg[0][0] + 3 * u * u * t * seg[1][0] +
                3 * u * t * t * seg[2][0] + t * t * t * seg[3][0];
        var y = u * u * u * seg[0][1] + 3 * u * u * t * seg[1][1] +
                3 * u * t * t * seg[2][1] + t * t * t * seg[3][1];
        var dx = 3 * u * u * (seg[1][0] - seg[0][0]) +
                  6 * u * t * (seg[2][0] - seg[1][0]) +
                  3 * t * t * (seg[3][0] - seg[2][0]);
        var dy = 3 * u * u * (seg[1][1] - seg[0][1]) +
                  6 * u * t * (seg[2][1] - seg[1][1]) +
                  3 * t * t * (seg[3][1] - seg[2][1]);
        var dLen = Math.sqrt(dx * dx + dy * dy) || 1;
        var nx = -dy / dLen;
        var ny = dx / dLen;
        var fade = 1;
        if (s === 0 && i === 0) fade = 0;
        else if (s === 0 && i === 1) fade = 0.45;
        else if (s === segments.length - 1 && i === steps) fade = 0;
        else if (s === segments.length - 1 && i === steps - 1) fade = 0.45;
        var wobble = Math.sin(index * 1.9) * 0.65 + Math.sin(index * 0.63 + 1.3) * 0.35;
        var offset = wobble * amplitude * fade;
        pts.push([x + nx * offset, y + ny * offset]);
        index += 1;
      }
    }
    var data = "M" + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
    for (var j = 0; j < pts.length - 1; j += 1) {
      var p0 = pts[j - 1] || pts[j];
      var p1 = pts[j];
      var p2 = pts[j + 1];
      var p3 = pts[j + 2] || p2;
      var c1x = p1[0] + (p2[0] - p0[0]) / 6;
      var c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6;
      var c2y = p2[1] - (p3[1] - p1[1]) / 6;
      data += " C" + c1x.toFixed(1) + " " + c1y.toFixed(1) +
              "," + c2x.toFixed(1) + " " + c2y.toFixed(1) +
              "," + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    }
    return data;
  }

  function sketchArrowHead(tip, tangent, amplitude) {
    var tLen = Math.sqrt(tangent[0] * tangent[0] + tangent[1] * tangent[1]) || 1;
    var ux = tangent[0] / tLen;
    var uy = tangent[1] / tLen;
    var backX = -ux;
    var backY = -uy;
    function wing(angle, length, bow) {
      var ca = Math.cos(angle);
      var sa = Math.sin(angle);
      var dx = backX * ca - backY * sa;
      var dy = backX * sa + backY * ca;
      var px = tip[0] + dx * length + (-dy) * amplitude * 0.35;
      var py = tip[1] + dy * length + dx * amplitude * 0.35;
      var c1x = tip[0] + dx * length * 0.35 + (-dy) * bow;
      var c1y = tip[1] + dy * length * 0.35 + dx * bow;
      var c2x = tip[0] + dx * length * 0.70 + (-dy) * bow * 0.65;
      var c2y = tip[1] + dy * length * 0.70 + dx * bow * 0.65;
      return " C" + c1x.toFixed(1) + " " + c1y.toFixed(1) +
             "," + c2x.toFixed(1) + " " + c2y.toFixed(1) +
             "," + px.toFixed(1) + " " + py.toFixed(1);
    }
    return "M" + tip[0].toFixed(1) + " " + tip[1].toFixed(1) +
      wing(0.50, 24, 2.6) +
      " M" + tip[0].toFixed(1) + " " + tip[1].toFixed(1) +
      wing(-0.58, 21, -2.2);
  }

  /* Arrow from the Talk button to Nova: a hand-drawn swoosh outside the box
     shaped like a loose pen stroke, with a sketched arrowhead. It stays
     visible while chatting. */
  function drawArrow() {
    if (!arrow || !arrowPath || !codeWindow) return;
    var gr = grid.getBoundingClientRect();
    if (!gr.width || !gr.height) return;
    arrow.setAttribute("viewBox", "0 0 " + gr.width + " " + gr.height);

    var b = talkBtn.getBoundingClientRect();
    var m = mageHero.getBoundingClientRect();
    var c = codeWindow.getBoundingClientRect();
    if (!b.width || !m.width || !c.width) return;

    var br = {
      left: b.left - gr.left, right: b.right - gr.left,
      top: b.top - gr.top, bottom: b.bottom - gr.top,
      width: b.width, height: b.height
    };
    var box = {
      left: c.left - gr.left, right: c.right - gr.left,
      top: c.top - gr.top, bottom: c.bottom - gr.top
    };
    var mage = {
      left: m.left - gr.left, right: m.right - gr.left,
      top: m.top - gr.top, bottom: m.bottom - gr.top,
      width: m.width, height: m.height
    };
    var ex, ey, segments, amplitude, tangent;

    if (box.left - br.right > 24) {
      /* Desktop: small upward hump out of the button, dive outside the box's
         left edge, big sweep under the box, then up to Nova's side. */
      var sx = br.right + 4;
      var sy = br.top + br.height * 0.5;
      var cornerX = box.left - 10;
      var cornerY = box.bottom + 23;
      ex = mage.left + mage.width * 0.18;
      ey = Math.max(box.bottom + 14, mage.top + mage.height * 0.55);
      var c3x = box.left + 72;
      var c3y = box.bottom + 135;
      var c2x = cornerX - (c3x - cornerX) * 0.35;
      var c2y = cornerY - (c3y - cornerY) * 0.35;
      var c4x = ex - 130;
      var c4y = box.bottom + 122;
      segments = [
        [[sx, sy], [sx + 37, sy - 78], [c2x, c2y], [cornerX, cornerY]],
        [[cornerX, cornerY], [c3x, c3y], [c4x, c4y], [ex, ey]]
      ];
      amplitude = 2.4;
      tangent = [ex - c4x, ey - c4y];
    } else {
      /* Stacked: curve over the box, slide outside its right edge, then bend
         left into Nova. */
      var sx2 = br.right - 4;
      var sy2 = br.top + br.height * 0.55;
      var edgeX = box.right + 18;
      var topY = box.top - 4;
      ex = mage.left + mage.width * 0.62;
      ey = Math.max(box.bottom + 42, mage.top + mage.height * 0.70);
      var hugY = box.top + (ey - box.top) * 0.75;
      segments = [
        [[sx2, sy2], [sx2 + 24, sy2 + 2], [edgeX, sy2 + 14], [edgeX, topY]],
        [[edgeX, topY], [edgeX, hugY], [edgeX, ey - 16], [ex, ey]]
      ];
      amplitude = 1.3;
      tangent = [ex - edgeX, 16];
    }

    arrowPath.setAttribute("d", sketchCurve(segments, amplitude));
    if (arrowHead) arrowHead.setAttribute("d", sketchArrowHead([ex, ey], tangent, amplitude));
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
