#!/usr/bin/env node
/**
 * md-docs-site — build.js
 * Gera um site estático a partir de uma pasta de arquivos .md,
 * com seções colapsáveis (baseadas em heading) e busca de termos
 * client-side (sem backend, sem internet).
 *
 * Uso: node build.js [docsDir] [outDir]
 */
const fs = require("fs");
const path = require("path");
const MarkdownIt = require("markdown-it");
const anchor = require("markdown-it-anchor");
const cheerio = require("cheerio");

const DOCS_DIR = path.resolve(process.argv[2] || "docs");
const OUT_DIR = path.resolve(process.argv[3] || "dist");
const ASSETS_SRC = path.join(__dirname, "assets");

const md = new MarkdownIt({ html: false, linkify: true, typographer: true }).use(
  anchor,
  { slugify: (s) => slugify(s) }
);

function slugify(str) {
  return String(str)
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

/** Percorre recursivamente docsDir e retorna lista de arquivos .md */
function walk(dir, base = dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(walk(full, base));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
      files.push({
        abs: full,
        rel: path.relative(base, full), // ex: guia/inicio.md
      });
    }
  }
  return files;
}

/** Transforma headings soltos em <details><summary> aninhados */
function nestSections($) {
  const $content = $("#content");
  const children = $content.children().toArray();
  children.forEach((el) => $(el).remove());

  const stack = [{ level: 0, $container: $content }];

  children.forEach((el) => {
    const tag = el.tagName ? el.tagName.toLowerCase() : "";
    const m = tag.match(/^h([1-6])$/);
    if (m) {
      const level = parseInt(m[1], 10);
      while (stack.length > 1 && stack[stack.length - 1].level >= level) {
        stack.pop();
      }
      const parent = stack[stack.length - 1];

      const $details = $("<details></details>")
        .addClass("section")
        .attr("data-level", level)
        .attr("open", "");
      const $summary = $("<summary></summary>");
      $summary.append(el); // move o heading real para dentro do summary
      const $body = $("<div></div>").addClass("section-body");

      $details.append($summary).append($body);
      parent.$container.append($details);
      stack.push({ level, $container: $body });
    } else {
      stack[stack.length - 1].$container.append(el);
    }
  });
}

/** Extrai entradas de busca (título + texto) de cada <details> */
function extractSearchEntries($, pageUrl, pageTitle) {
  const entries = [];
  $("#content details.section").each((_, el) => {
    const $el = $(el);
    const id = $el.find("> summary [id]").first().attr("id") || "";
    const title = $el.find("> summary").first().text().trim();
    const text = $el
      .find("> .section-body")
      .first()
      .text()
      .replace(/\s+/g, " ")
      .trim();
    entries.push({
      url: id ? `/${pageUrl}#${id}` : `/${pageUrl}`,
      pageTitle,
      title: title || pageTitle,
      text: text.slice(0, 4000),
    });
  });
  // fallback: se a página não tiver nenhum heading, indexa o corpo todo
  if (entries.length === 0) {
    const text = $("#content").text().replace(/\s+/g, " ").trim();
    entries.push({ url: `/${pageUrl}`, pageTitle, title: pageTitle, text: text.slice(0, 4000) });
  }
  return entries;
}

/** Constrói árvore de navegação a partir dos caminhos relativos */
function buildNavTree(files) {
  const root = { type: "dir", name: "", children: {} };
  for (const f of files) {
    const parts = f.rel.split(path.sep);
    let node = root;
    parts.forEach((part, i) => {
      const isFile = i === parts.length - 1;
      if (isFile) {
        const name = part.replace(/\.md$/i, "");
        node.children[part] = {
          type: "file",
          name,
          url: f.rel.replace(/\.md$/i, ".html").split(path.sep).join("/"),
        };
      } else {
        if (!node.children[part]) {
          node.children[part] = { type: "dir", name: part, children: {} };
        }
        node = node.children[part];
      }
    });
  }
  return root;
}

function renderNav(node, currentUrl, depth = 0) {
  const entries = Object.values(node.children).sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name, "pt-BR");
  });
  if (entries.length === 0) return "";
  let html = `<ul class="nav-list nav-depth-${depth}">`;
  for (const entry of entries) {
    if (entry.type === "dir") {
      html += `<li class="nav-dir"><span class="nav-dir-label">${escapeHtml(
        entry.name
      )}</span>${renderNav(entry, currentUrl, depth + 1)}</li>`;
    } else {
      const active = entry.url === currentUrl ? " active" : "";
      html += `<li class="nav-file"><a class="nav-link${active}" href="/${entry.url}">${escapeHtml(
        entry.name
      )}</a></li>`;
    }
  }
  html += "</ul>";
  return html;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function pageTemplate({ title, navHtml, contentHtml, breadcrumb }) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(title)} · Docs</title>
<link rel="stylesheet" href="/assets/style.css" />
</head>
<body>
<div class="layout">
  <button id="nav-toggle" class="nav-toggle" aria-label="Abrir menu">☰</button>
  <aside class="sidebar" id="sidebar">
    <div class="sidebar-header">
      <a href="/index.html" class="brand">📚 Docs</a>
    </div>
    <div class="search-box">
      <input id="search-input" type="text" placeholder="Buscar termos..." autocomplete="off" />
      <div id="search-results" class="search-results hidden"></div>
    </div>
    <nav class="nav">
      ${navHtml}
    </nav>
  </aside>
  <main class="content">
    <div class="content-toolbar">
      <span class="breadcrumb">${breadcrumb}</span>
      <div class="toolbar-actions">
        <button id="expand-all" class="toolbar-btn">Expandir tudo</button>
        <button id="collapse-all" class="toolbar-btn">Colapsar tudo</button>
      </div>
    </div>
    <article id="content">
      ${contentHtml}
    </article>
  </main>
</div>
<script src="/assets/site.js"></script>
</body>
</html>`;
}

function build() {
  if (!fs.existsSync(DOCS_DIR)) {
    console.error(`Pasta de docs não encontrada: ${DOCS_DIR}`);
    process.exit(1);
  }
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const files = walk(DOCS_DIR);
  if (files.length === 0) {
    console.error(`Nenhum arquivo .md encontrado em ${DOCS_DIR}`);
    process.exit(1);
  }

  const navTree = buildNavTree(files);
  const allSearchEntries = [];
  const pages = [];

  for (const f of files) {
    const raw = fs.readFileSync(f.abs, "utf-8");
    const rendered = md.render(raw);
    const $ = cheerio.load(`<div id="content">${rendered}</div>`, null, false);

    nestSections($);

    const outRel = f.rel.replace(/\.md$/i, ".html").split(path.sep).join("/");
    const firstH1 = $("#content h1").first().text().trim();
    const title = firstH1 || path.basename(f.rel, ".md");

    const entries = extractSearchEntries($, outRel, title);
    allSearchEntries.push(...entries);

    pages.push({ outRel, title, $ });
  }

  for (const page of pages) {
    const navHtml = renderNav(navTree, page.outRel);
    const html = pageTemplate({
      title: page.title,
      navHtml,
      contentHtml: page.$("#content").html(),
      breadcrumb: escapeHtml(page.outRel.replace(/\.html$/, "")),
    });
    const outPath = path.join(OUT_DIR, page.outRel);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html, "utf-8");
  }

  // index.html: usa o primeiro arquivo como página inicial, ou cria um índice simples
  const indexCandidate = pages.find(
    (p) => p.outRel.toLowerCase() === "index.html" || p.outRel.toLowerCase() === "readme.html"
  );
  if (indexCandidate) {
    fs.copyFileSync(
      path.join(OUT_DIR, indexCandidate.outRel),
      path.join(OUT_DIR, "index.html")
    );
  } else {
    const navHtml = renderNav(navTree, "");
    const listHtml = pages
      .map((p) => `<li><a href="/${p.outRel}">${escapeHtml(p.title)}</a></li>`)
      .join("");
    const html = pageTemplate({
      title: "Índice",
      navHtml,
      contentHtml: `<h1>Documentação</h1><ul>${listHtml}</ul>`,
      breadcrumb: "índice",
    });
    fs.writeFileSync(path.join(OUT_DIR, "index.html"), html, "utf-8");
  }

  // copia assets
  fs.mkdirSync(path.join(OUT_DIR, "assets"), { recursive: true });
  for (const file of fs.readdirSync(ASSETS_SRC)) {
    fs.copyFileSync(path.join(ASSETS_SRC, file), path.join(OUT_DIR, "assets", file));
  }

  // grava índice de busca
  fs.writeFileSync(
    path.join(OUT_DIR, "search-index.json"),
    JSON.stringify(allSearchEntries),
    "utf-8"
  );

  console.log(`Build concluído: ${pages.length} página(s) em ${OUT_DIR}`);
}

build();
