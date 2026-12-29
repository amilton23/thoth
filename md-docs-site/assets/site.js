(function () {
  "use strict";

  // ---- Expand / Collapse all ----
  var expandBtn = document.getElementById("expand-all");
  var collapseBtn = document.getElementById("collapse-all");
  function setAll(open) {
    document.querySelectorAll("#content details.section").forEach(function (d) {
      d.open = open;
    });
  }
  if (expandBtn) expandBtn.addEventListener("click", function () { setAll(true); });
  if (collapseBtn) collapseBtn.addEventListener("click", function () { setAll(false); });

  // ---- Mobile nav toggle ----
  var navToggle = document.getElementById("nav-toggle");
  var sidebar = document.getElementById("sidebar");
  if (navToggle && sidebar) {
    navToggle.addEventListener("click", function () {
      sidebar.classList.toggle("open");
    });
    document.addEventListener("click", function (e) {
      if (
        sidebar.classList.contains("open") &&
        !sidebar.contains(e.target) &&
        e.target !== navToggle
      ) {
        sidebar.classList.remove("open");
      }
    });
  }

  // ---- Auto-open ancestor sections when landing on a hash ----
  function openToHash() {
    if (!location.hash) return;
    var el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!el) return;
    var node = el.closest("details.section");
    while (node) {
      node.open = true;
      node = node.parentElement ? node.parentElement.closest("details.section") : null;
    }
    setTimeout(function () {
      el.scrollIntoView({ block: "start" });
    }, 30);
  }
  openToHash();
  window.addEventListener("hashchange", openToHash);

  // ---- Search ----
  var input = document.getElementById("search-input");
  var resultsBox = document.getElementById("search-results");
  if (!input || !resultsBox) return;

  var INDEX = null;
  var indexPromise = fetch("/search-index.json")
    .then(function (r) { return r.json(); })
    .then(function (data) { INDEX = data; })
    .catch(function (err) { console.error("Falha ao carregar índice de busca:", err); });

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function highlight(text, terms) {
    var out = text;
    terms.forEach(function (t) {
      if (!t) return;
      var re = new RegExp("(" + escapeRegExp(t) + ")", "ig");
      out = out.replace(re, "<mark>$1</mark>");
    });
    return out;
  }

  function snippet(text, terms) {
    var lower = text.toLowerCase();
    var pos = -1;
    for (var i = 0; i < terms.length; i++) {
      var p = lower.indexOf(terms[i]);
      if (p !== -1) { pos = p; break; }
    }
    if (pos === -1) return text.slice(0, 140);
    var start = Math.max(0, pos - 50);
    var end = Math.min(text.length, pos + 110);
    return (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
  }

  function search(query) {
    if (!INDEX) return [];
    var terms = query
      .toLowerCase()
      .split(/\s+/)
      .map(function (t) { return t.trim(); })
      .filter(Boolean);
    if (terms.length === 0) return [];

    var scored = [];
    for (var i = 0; i < INDEX.length; i++) {
      var entry = INDEX[i];
      var haystackTitle = entry.title.toLowerCase();
      var haystackText = entry.text.toLowerCase();
      var score = 0;
      var matchedAll = true;
      for (var j = 0; j < terms.length; j++) {
        var t = terms[j];
        var inTitle = haystackTitle.indexOf(t) !== -1;
        var inText = haystackText.indexOf(t) !== -1;
        if (!inTitle && !inText) { matchedAll = false; break; }
        if (inTitle) score += 10;
        if (inText) score += 1;
      }
      if (matchedAll) scored.push({ entry: entry, score: score });
    }
    scored.sort(function (a, b) { return b.score - a.score; });
    return scored.slice(0, 20).map(function (s) { return { entry: s.entry, terms: terms }; });
  }

  function render(query) {
    if (!query.trim()) {
      resultsBox.classList.add("hidden");
      resultsBox.innerHTML = "";
      return;
    }
    var results = search(query);
    if (results.length === 0) {
      resultsBox.innerHTML = '<div class="search-empty">Nenhum resultado para “' + query + '”.</div>';
      resultsBox.classList.remove("hidden");
      return;
    }
    resultsBox.innerHTML = results
      .map(function (r) {
        var e = r.entry;
        var snip = snippet(e.text, r.terms);
        return (
          '<a class="search-result" href="' +
          e.url +
          '">' +
          '<div class="sr-path">' + e.pageTitle + '</div>' +
          '<div class="sr-title">' + highlight(e.title, r.terms) + "</div>" +
          '<div class="sr-snippet">' + highlight(snip, r.terms) + "</div>" +
          "</a>"
        );
      })
      .join("");
    resultsBox.classList.remove("hidden");
  }

  var debounceTimer;
  input.addEventListener("input", function () {
    clearTimeout(debounceTimer);
    var q = input.value;
    debounceTimer = setTimeout(function () {
      indexPromise.then(function () { render(q); });
    }, 80);
  });

  input.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      resultsBox.classList.add("hidden");
      input.blur();
    }
  });

  document.addEventListener("click", function (e) {
    if (!resultsBox.contains(e.target) && e.target !== input) {
      resultsBox.classList.add("hidden");
    }
  });

  // Ctrl/Cmd+K foca a busca
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      input.focus();
    }
  });
})();
