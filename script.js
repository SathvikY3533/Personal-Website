/* =========================================================
   Dark Mode Toggle
========================================================= */
document.getElementById('mode-btn').addEventListener('click', () => {
  document.body.classList.toggle('dark');
});

/* Black skill logos get a white variant in dark mode (assets/images/tools/dark/).
   Logos are re-pointed whenever the color mode changes. */
const DARK_TOOL_LOGOS = new Set([
  'KiCad', 'STM32', 'Git', 'JetsonNano', 'RaspberryPi',
  'PCBDesign', 'OpenAI', 'CSV', 'Soldering', '3DPrinting', 'ROS'
]);
function toolLogoSrc(name, dark) {
  return dark && DARK_TOOL_LOGOS.has(name)
    ? `/assets/images/tools/dark/${name}.svg`
    : `/assets/images/tools/${name}.svg`;
}
function syncToolLogos() {
  const dark = document.body.classList.contains('dark');
  document.querySelectorAll('img.tool-logo').forEach(img => {
    img.src = toolLogoSrc(img.dataset.tool, dark);
  });
}
new MutationObserver(syncToolLogos).observe(document.body, { attributes: true, attributeFilter: ['class'] });

/* =========================================================
   Load Projects
========================================================= */
let allProjects = [];
let rawProjects = []; // un-normalized copy, used when saving edits locally

fetch(`/projects/projects.json`)
  .then(r => r.json())
  .then(data => {
    rawProjects = data;
    allProjects = data.map(normalizeProject);

    // My Favs: featured board designs lead, then the other featured projects.
    // Everything else goes in the Projects Gallery.
    const boards = sortByDateDesc(allProjects.filter(isBoard));
    const mainProjects = allProjects.filter(p => !isBoard(p));

    const featuredBoards = boards.filter(p => p.featured);
    const featuredMain = sortByDateDesc(mainProjects.filter(p => p.featured));
    const favs = [...featuredBoards, ...featuredMain];
    const topList = favs.length > 0 ? favs : sortByDateDesc(mainProjects).slice(0, 3);
    const galleryList = allProjects.filter(p => !topList.includes(p));

    buildTopProjects(topList);
    buildProjectIndex(galleryList);
  })
  .catch(err => {
    console.error('Failed to load projects.json', err);
  });

/* -------------------------------------------------------
   Backward-compatible normalization
------------------------------------------------------- */
function normalizeProject(p) {
  if (Array.isArray(p.media)) return p;

  const media = [];
  if (p.image) media.push({ type: 'image', src: p.image });

  if (p.video) {
    if (typeof p.video === 'string' && p.video.includes('<iframe')) {
      const match = p.video.match(/src=["']([^"']+)["']/);
      if (match) media.push({ type: 'video-youtube', src: match[1] });
    } else if (typeof p.video === 'string') {
      media.push({ type: 'video-local', src: p.video });
    }
  }

  if (p.stl) media.push({ type: 'stl', src: p.stl });

  return { ...p, media };
}

function buildBullets(items, cls) {
  const ul = document.createElement('ul');
  ul.className = cls;
  items.forEach(t => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
  return ul;
}

/* -------------------------------------------------------
   Tool pill rendering
------------------------------------------------------- */
function buildToolPill(tool) {
  const pill = document.createElement('span');
  pill.className = 'tool-pill';

  if (tool.endsWith('.svg')) {
    const name = tool.replace('.svg', '');
    const img = document.createElement('img');
    img.className = 'tool-logo';
    img.dataset.tool = name;
    img.src = toolLogoSrc(name, document.body.classList.contains('dark'));
    img.alt = name;
    img.title = name;
    img.loading = 'lazy';
    pill.appendChild(img);
  } else {
    pill.appendChild(document.createTextNode(tool));
  }
  return pill;
}

function buildToolsRow(tools) {
  const row = document.createElement('div');
  row.className = 'tile-tools';
  (tools || []).forEach(t => row.appendChild(buildToolPill(t)));
  return row;
}

/* =========================================================
   Top Projects (Featured)
========================================================= */
function buildTopProjects(projects) {
  const container = document.getElementById('top-projects-container');
  container.innerHTML = '';
  container.classList.add('bento');

  const [first, second, third, ...rest] = projects;

  // Row 1: the two lead projects side by side, half and half.
  const lead = document.createElement('div');
  lead.className = 'bento-row bento-pair';
  if (first) lead.appendChild(buildTopCard(first, true));
  if (second) lead.appendChild(buildTopCard(second, true));
  container.appendChild(lead);

  // Row 2: the third project as one wide card (text left, media right).
  if (third) {
    const wideRow = document.createElement('div');
    wideRow.className = 'bento-row bento-wide';
    const wide = buildTopCard(third, false);
    wide.classList.add('wide-card');
    wideRow.appendChild(wide);
    container.appendChild(wideRow);
  }

  // Remaining favorites share a row underneath.
  if (rest.length) {
    const row = document.createElement('div');
    row.className = 'bento-row bento-rest';
    rest.forEach(p => row.appendChild(buildTopCard(p, false)));
    container.appendChild(row);
  }
}

function buildTopCard(p, isFirst) {
  const card = document.createElement('div');
  card.className = 'top-card' + (isFirst ? ' first-card' : '');
  card.addEventListener('click', () => openProjectModal(p));

  const cardContent = document.createElement('div');
  cardContent.className = 'card-content';

  if (p.date) {
    const date = document.createElement('div');
    date.className = 'tile-date';
    date.textContent = p.date;
    cardContent.appendChild(date);
  }

  const title = document.createElement('div');
  title.className = 'tile-title';
  title.textContent = p.title;
  cardContent.appendChild(title);

  if (p.role) {
    const role = document.createElement('div');
    role.className = 'tile-role';
    role.textContent = p.role;
    cardContent.appendChild(role);
  }

  if (p.impact) {
    const impact = document.createElement('p');
    impact.className = 'tile-impact';
    impact.textContent = p.impact;
    cardContent.appendChild(impact);
  }

  if (Array.isArray(p.highlights) && p.highlights.length) {
    cardContent.appendChild(buildBullets(p.highlights, 'tile-bullets'));
  } else if (p.summary) {
    const summary = document.createElement('p');
    summary.className = 'tile-desc';
    summary.textContent = p.summary;
    cardContent.appendChild(summary);
  }

  const firstMedia = p.media && p.media[0];
  if (firstMedia) {
    const mediaEl = buildInlineCardMedia(firstMedia, p);
    if (mediaEl) cardContent.appendChild(mediaEl);
  }

  card.appendChild(cardContent);

  const footer = document.createElement('div');
  footer.className = 'card-footer';

  if (p.link) {
    const linkBtn = document.createElement('a');
    linkBtn.href = p.link;
    linkBtn.target = '_blank';
    linkBtn.rel = 'noopener';
    linkBtn.textContent = p.linkLabel || 'Learn More';
    linkBtn.addEventListener('click', e => e.stopPropagation());
    footer.appendChild(linkBtn);
  }

  footer.appendChild(buildToolsRow(p.tools));
  card.appendChild(footer);

  attachEditBubble(card, p);
  return card;
}

function buildInlineCardMedia(m, project) {
  switch (m.type) {
    case 'image': {
      const img = document.createElement('img');
      img.src = m.src;
      img.alt = m.caption || project.title;
      img.className = 'card-media-img';
      img.loading = 'lazy';
      return img;
    }
    case 'video-local': {
      const video = document.createElement('video');
      video.src = m.src;
      video.className = 'card-media-video';
      video.muted = true;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      video.controls = true;
      return video;
    }
    case 'video-youtube': {
      const wrap = document.createElement('div');
      wrap.className = 'video-container card-media-youtube';
      const iframe = document.createElement('iframe');
      iframe.src = m.src;
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      iframe.loading = 'lazy';
      wrap.appendChild(iframe);
      return wrap;
    }
    case 'stl': {
      const id = 'card-stl-' + Math.random().toString(36).slice(2, 9);
      const wrap = document.createElement('div');
      wrap.id = id;
      wrap.className = 'card-media-stl';
      requestAnimationFrame(() => {
        import('./stlShow.js').then(mod => mod.showSTL(id, m.src));
      });
      return wrap;
    }
    case 'pcb-iframe':
      return buildPcbViewer(m, project, 'video-container card-media-youtube');
    case 'sketchfab': {
      const wrap = document.createElement('div');
      wrap.className = 'video-container card-media-youtube';
      const iframe = document.createElement('iframe');
      iframe.src = m.src;
      iframe.allowFullscreen = true;
      iframe.loading = 'lazy';
      iframe.setAttribute('frameborder', '0');
      wrap.appendChild(iframe);
      return wrap;
    }
    default:
      return null;
  }
}

/* =========================================================
   3D board viewers (Autodesk 360 embeds)
   -----------------------------------------------------------
   The embeds are heavy, so:
   - Each viewer shows its board render (or a light placeholder)
     until the real viewer is ready, then fades the viewer in.
   - The iframe is only created when its tile scrolls near the
     screen; the page preconnects to Autodesk a bit earlier.
   - Viewers load one at a time (a queue), so several embeds
     never fight over the network. Popup viewers jump the queue.
   - Each iframe is laid out at least VIEWER_RENDER_MIN_WIDTH
     wide so Autodesk's toolbar stays on one row, scaled down to
     fit, and that bottom toolbar strip is cropped off. Drag to
     orbit and scroll to zoom still work.
========================================================= */
const VIEWER_RENDER_MIN_WIDTH = 1280; // px the embedded viewer lays itself out at, at least
const VIEWER_TOOLBAR_CROP = 72;       // px (in viewer space) of Autodesk's bottom toolbar to hide
const VIEWER_SETTLE_MS = 2500;        // the model streams in after the iframe's load event
const VIEWER_TIMEOUT_MS = 12000;      // never let one slow viewer block the queue for long

const viewerQueue = [];
let viewerLoading = false;
const preconnectedOrigins = new Set();

function preconnectViewer(src) {
  let origin;
  try { origin = new URL(src, location.href).origin; } catch { return; }
  if (preconnectedOrigins.has(origin)) return;
  preconnectedOrigins.add(origin);
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = origin;
  link.crossOrigin = '';
  document.head.appendChild(link);
}

function runNextViewer() {
  if (viewerLoading) return;
  const job = viewerQueue.shift();
  if (!job) return;
  viewerLoading = true;
  let done = false;
  job(() => {
    if (done) return;
    done = true;
    viewerLoading = false;
    runNextViewer();
  });
}

function queueViewer(job, urgent) {
  if (urgent) viewerQueue.unshift(job); else viewerQueue.push(job);
  runNextViewer();
}

function fitViewerFrame(wrap, iframe) {
  const w = wrap.clientWidth, h = wrap.clientHeight;
  if (!w || !h) return;
  const k = Math.max(2, VIEWER_RENDER_MIN_WIDTH / w);
  iframe.style.width = Math.round(w * k) + 'px';
  iframe.style.height = Math.round(h * k + VIEWER_TOOLBAR_CROP) + 'px';
  iframe.style.transform = `scale(${1 / k})`;
}

const viewerNearObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      viewerNearObserver.unobserve(e.target);
      e.target._startViewer && e.target._startViewer();
    }), { rootMargin: '250px 0px' })
  : null;
const viewerSoonObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver(entries => entries.forEach(e => {
      if (!e.isIntersecting) return;
      viewerSoonObserver.unobserve(e.target);
      preconnectViewer(e.target.dataset.viewerSrc);
    }), { rootMargin: '1000px 0px' })
  : null;

function buildPcbViewer(m, project, className, { urgent = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = className + ' pcb-viewer';
  wrap.dataset.viewerSrc = m.src;

  if (m.poster) {
    const poster = document.createElement('img');
    poster.className = 'pcb-poster';
    poster.src = m.poster;
    poster.alt = '';
    poster.decoding = 'async';
    poster.addEventListener('error', () => poster.remove());
    wrap.appendChild(poster);
  }

  if (wrap.requestFullscreen) {
    const fs = document.createElement('button');
    fs.type = 'button';
    fs.className = 'pcb-fullscreen';
    fs.setAttribute('aria-label', 'View 3D model fullscreen');
    fs.title = 'Fullscreen';
    fs.textContent = '⛶';
    fs.addEventListener('click', e => {
      e.stopPropagation();
      if (document.fullscreenElement) document.exitFullscreen();
      else wrap.requestFullscreen().catch(() => {});
    });
    wrap.appendChild(fs);
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    preconnectViewer(m.src);
    queueViewer(next => {
      if (!wrap.isConnected) return next(); // tile or popup already gone
      const iframe = document.createElement('iframe');
      iframe.title = `${project.title} — interactive 3D model`;
      iframe.allow = 'fullscreen';
      iframe.allowFullscreen = true;
      iframe.setAttribute('frameborder', '0');
      iframe.src = m.src;
      wrap.appendChild(iframe);
      fitViewerFrame(wrap, iframe);
      if ('ResizeObserver' in window) new ResizeObserver(() => fitViewerFrame(wrap, iframe)).observe(wrap);

      let settled = false;
      const timeout = setTimeout(reveal, VIEWER_TIMEOUT_MS);
      // If the popup holding this viewer closes mid-load, free the queue right away.
      const gone = setInterval(() => { if (!wrap.isConnected) reveal(); }, 500);
      iframe.addEventListener('load', () => setTimeout(reveal, VIEWER_SETTLE_MS), { once: true });
      function reveal() {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        clearInterval(gone);
        wrap.classList.add('is-ready');
        next();
      }
    }, urgent);
  }
  wrap._startViewer = start;

  if (urgent || !viewerNearObserver) {
    requestAnimationFrame(start);
  } else {
    viewerSoonObserver.observe(wrap);
    viewerNearObserver.observe(wrap);
  }
  return wrap;
}

/* =========================================================
   Board Designs — dedicated PCB showcase
   -----------------------------------------------------------
   A row of expanding panels. Exactly one board is "open" at a
   time: it grows to reveal the interactive 3D model + details,
   while the other boards collapse to a slim tile showing just
   a one-line hook. Clicking a collapsed tile smoothly swaps
   which board is open. Only the open board mounts its (heavy)
   3D iframe, so nothing loads until you ask for it.
========================================================= */
function isBoard(p) {
  if (p.category === 'board') return true;
  // Fallback: treat anything whose primary media is a PCB embed as a board,
  // so older entries work even without the explicit category tag.
  return Array.isArray(p.media) && p.media.some(m => m && m.type === 'pcb-iframe');
}

function buildBoardsShowcase(boards) {
  const container = document.getElementById('boards-showcase');
  if (!container) return;

  const section = container.closest('section');
  if (!boards || boards.length === 0) {
    if (section) section.style.display = 'none';
    return;
  }

  container.innerHTML = '';
  container.classList.add('boards-showcase');

  let activeIndex = 0;
  const panels = boards.map((board, i) => buildBoardPanel(board, i));

  function setActive(i) {
    if (i === activeIndex) return;
    panels[activeIndex].collapse();
    activeIndex = i;
    panels[activeIndex].expand();
  }

  panels.forEach((panel, i) => {
    panel.el.addEventListener('click', () => setActive(i));
    panel.spine.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActive(i); }
    });
    container.appendChild(panel.el);
  });

  panels[0].expand(); // open the first board (mounts its viewer)
}

function buildBoardPanel(board, index) {
  const el = document.createElement('article');
  el.className = 'board-panel';
  el.dataset.index = index;

  const num = String(index + 1).padStart(2, '0');

  /* ---- Spine: always visible (the collapsed teaser face) ---- */
  const spine = document.createElement('div');
  spine.className = 'board-spine';
  spine.tabIndex = 0;
  spine.setAttribute('role', 'button');
  spine.setAttribute('aria-label', `Open ${board.title}`);

  const spineNum = document.createElement('span');
  spineNum.className = 'board-num';
  spineNum.textContent = num;
  spine.appendChild(spineNum);

  const spineTitle = document.createElement('h3');
  spineTitle.className = 'board-spine-title';
  spineTitle.textContent = boardShortTitle(board.title);
  spine.appendChild(spineTitle);

  const hook = document.createElement('p');
  hook.className = 'board-hook';
  hook.textContent = board.hook || board.summary || '';
  spine.appendChild(hook);

  const cue = document.createElement('span');
  cue.className = 'board-cue';
  cue.textContent = 'Open 3D model →';
  spine.appendChild(cue);

  el.appendChild(spine);

  /* ---- Content: revealed only when this panel is open ---- */
  const content = document.createElement('div');
  content.className = 'board-content';

  const meta = document.createElement('div');
  meta.className = 'board-meta';

  const eyebrow = document.createElement('div');
  eyebrow.className = 'board-eyebrow';
  const idxTag = document.createElement('span');
  idxTag.className = 'board-num';
  idxTag.textContent = num;
  eyebrow.appendChild(idxTag);
  if (board.date) {
    const d = document.createElement('span');
    d.className = 'tile-date';
    d.textContent = board.date;
    eyebrow.appendChild(d);
  }
  meta.appendChild(eyebrow);

  const title = document.createElement('h3');
  title.className = 'board-title';
  title.textContent = board.title;
  meta.appendChild(title);

  if (board.role) {
    const role = document.createElement('div');
    role.className = 'tile-role';
    role.textContent = board.role;
    meta.appendChild(role);
  }

  if (board.summary) {
    const sum = document.createElement('p');
    sum.className = 'board-summary';
    sum.textContent = board.summary;
    meta.appendChild(sum);
  }

  meta.appendChild(buildToolsRow(board.tools));

  const detailsBtn = document.createElement('button');
  detailsBtn.type = 'button';
  detailsBtn.className = 'board-details-btn';
  detailsBtn.textContent = 'Full write-up →';
  detailsBtn.addEventListener('click', e => { e.stopPropagation(); openProjectModal(board); });
  meta.appendChild(detailsBtn);

  const media = document.createElement('div');
  media.className = 'board-viewer';
  const firstMedia = board.media && board.media[0];

  content.appendChild(media);
  content.appendChild(meta);
  el.appendChild(content);

  attachEditBubble(el, board);

  let mounted = false;
  function mountMedia() {
    if (mounted || !firstMedia) return;
    mounted = true;
    const el2 = buildInlineCardMedia(firstMedia, board);
    if (el2) media.appendChild(el2);
    if (firstMedia.caption) {
      const cap = document.createElement('div');
      cap.className = 'board-caption';
      cap.textContent = firstMedia.caption;
      media.appendChild(cap);
    }
  }

  return {
    el,
    spine,
    expand() { el.classList.add('active'); mountMedia(); },
    collapse() { el.classList.remove('active'); },
  };
}

// Strip the shared "— LHR Solar Car"-style suffix for the compact spine label.
function boardShortTitle(title) {
  return String(title).split(/\s+[—–-]\s+/)[0].trim();
}

/* =========================================================
   Project Index — a compact, filterable grid (replaces the
   old one-per-row timeline, which made the page too long).
   Cards wrap into multiple columns; a filter bar above lets
   you narrow the grid down by date/era. Chronological info
   isn't lost — it's just a tag + filter instead of forcing
   one project per row.
========================================================= */
function buildProjectIndex(projects) {
  const sorted = sortByDateDesc(projects);
  buildFilterBar(sorted);
  buildIndexGrid(sorted);
}

function buildFilterBar(sorted) {
  const bar = document.getElementById('filter-bar');
  bar.innerHTML = '';

  const dates = [];
  sorted.forEach(p => {
    if (p.date && !dates.includes(p.date)) dates.push(p.date);
  });

  const allChip = makeFilterChip('All', true);
  allChip.addEventListener('click', () => setFilter(null, allChip));
  bar.appendChild(allChip);

  dates.forEach(date => {
    const chip = makeFilterChip(date, false);
    chip.addEventListener('click', () => setFilter(date, chip));
    bar.appendChild(chip);
  });

  function setFilter(date, activeChip) {
    Array.from(bar.children).forEach(c => c.classList.remove('active'));
    activeChip.classList.add('active');
    document.querySelectorAll('.spec-card').forEach(card => {
      card.classList.toggle('is-hidden', !!date && card.dataset.date !== date);
    });
  }
}

function makeFilterChip(label, active) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'filter-chip' + (active ? ' active' : '');
  chip.textContent = label;
  return chip;
}

function buildIndexGrid(sorted) {
  const container = document.getElementById('index-container');
  container.innerHTML = '';
  container.className = 'project-grid';

  sorted.forEach(p => {
    const card = document.createElement('div');
    card.className = 'spec-card';
    if (p.date) card.dataset.date = p.date;
    card.addEventListener('click', () => openProjectModal(p));

    if (p.date) {
      const date = document.createElement('div');
      date.className = 'tile-date';
      date.textContent = p.date;
      card.appendChild(date);
    }

    const title = document.createElement('div');
    title.className = 'tile-title';
    title.textContent = p.title;
    card.appendChild(title);

    if (p.role) {
      const role = document.createElement('div');
      role.className = 'tile-role';
      role.textContent = p.role;
      card.appendChild(role);
    }

    if (Array.isArray(p.highlights) && p.highlights.length) {
      card.appendChild(buildBullets(p.highlights, 'tile-bullets'));
    } else {
      const summary = document.createElement('div');
      summary.className = 'tile-desc';
      summary.textContent = p.summary || '';
      card.appendChild(summary);
    }

    card.appendChild(buildToolsRow(p.tools));

    attachEditBubble(card, p);
    container.appendChild(card);
  });
}

function sortByDateDesc(projects) {
  // Projects with a "priority" number come first (1 = top, 2 = next, ...),
  // then everything else sorted by year (newest first), then undated ones.
  const prioritized = projects
    .filter(p => Number.isFinite(p.priority))
    .sort((a, b) => a.priority - b.priority);

  const rest = projects.filter(p => !Number.isFinite(p.priority));
  const withYear = [];
  const withoutYear = [];
  rest.forEach(p => {
    const match = (p.date || '').match(/(\d{4})(?!.*\d{4})/);
    if (match) withYear.push({ p, year: parseInt(match[1], 10) });
    else withoutYear.push(p);
  });
  withYear.sort((a, b) => b.year - a.year);
  return [...prioritized, ...withYear.map(x => x.p), ...withoutYear];
}

/* =========================================================
   Unified Project Modal
========================================================= */
let activeModal = null;
let activeModalKeyHandler = null;

function closeModal() {
  if (!activeModal) return;
  const overlay = activeModal;
  activeModal = null;
  overlay.classList.remove('active');
  if (activeModalKeyHandler) {
    document.removeEventListener('keydown', activeModalKeyHandler);
    activeModalKeyHandler = null;
  }
  setTimeout(() => overlay.remove(), 220);
}

function openOverlayShell(extraClass) {
  closeModal();

  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.addEventListener('click', e => { if (e.target === overlay) closeModal(); });

  const card = document.createElement('div');
  card.className = 'modal-card' + (extraClass ? ' ' + extraClass : '');
  overlay.appendChild(card);

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('active'));

  activeModal = overlay;
  activeModalKeyHandler = e => { if (e.key === 'Escape') closeModal(); };
  document.addEventListener('keydown', activeModalKeyHandler);

  return card;
}

function buildModalHeader({ title, role, date }) {
  const header = document.createElement('div');
  header.className = 'modal-header';

  const left = document.createElement('div');
  if (date) {
    const dateEl = document.createElement('div');
    dateEl.className = 'modal-date';
    dateEl.textContent = date;
    left.appendChild(dateEl);
  }
  const h2 = document.createElement('h2');
  h2.className = 'modal-title';
  h2.textContent = title;
  left.appendChild(h2);

  if (role) {
    const sub = document.createElement('div');
    sub.className = 'modal-role';
    sub.textContent = role;
    left.appendChild(sub);
  }

  const closeBtn = document.createElement('button');
  closeBtn.className = 'modal-close';
  closeBtn.innerHTML = '&#10005;';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.addEventListener('click', closeModal);

  header.appendChild(left);
  header.appendChild(closeBtn);
  return header;
}

function openProjectModal(project) {
  const card = openOverlayShell();
  card.appendChild(buildModalHeader(project));

  const body = document.createElement('div');
  body.className = 'modal-body';

  if (project.impact) {
    const impact = document.createElement('p');
    impact.className = 'modal-impact';
    impact.textContent = project.impact;
    body.appendChild(impact);
  }

  if (project.media && project.media.length > 0) {
    body.appendChild(buildMediaGallery(project.media, project));
  }

  if (Array.isArray(project.details) && project.details.length) {
    body.appendChild(buildBullets(project.details, 'modal-bullets'));
  } else if (project.description) {
    const desc = document.createElement('p');
    desc.className = 'modal-description';
    desc.textContent = project.description;
    body.appendChild(desc);
  } else if (project.summary) {
    const desc = document.createElement('p');
    desc.className = 'modal-description';
    desc.textContent = project.summary;
    body.appendChild(desc);
  }

  const footer = document.createElement('div');
  footer.className = 'modal-footer';
  footer.appendChild(buildToolsRow(project.tools));

  if (project.link) {
    const a = document.createElement('a');
    a.href = project.link;
    a.target = '_blank';
    a.rel = 'noopener';
    a.className = 'modal-link';
    a.textContent = (project.linkLabel || 'Learn More') + ' ↗';
    footer.appendChild(a);
  }

  // Optional extra links, e.g. [{ "label": "One-pager (PDF)", "href": "/assets/docs/x.pdf" }]
  (Array.isArray(project.links) ? project.links : []).forEach(l => {
    if (!l || !l.href) return;
    const a = document.createElement('a');
    a.href = l.href;
    a.target = '_blank';
    a.rel = 'noopener';
    a.className = 'modal-link';
    a.textContent = (l.label || 'Link') + ' ↗';
    footer.appendChild(a);
  });

  body.appendChild(footer);
  card.appendChild(body);
}

/* -------------------------------------------------------
   Media Gallery
------------------------------------------------------- */
function buildMediaGallery(mediaItems, project) {
  const gallery = document.createElement('div');
  gallery.className = 'media-gallery';

  const viewport = document.createElement('div');
  viewport.className = 'gallery-viewport';

  const captionEl = document.createElement('div');
  captionEl.className = 'gallery-caption';
  captionEl.textContent = (mediaItems[0] && mediaItems[0].caption) || '';

  let current = 0;

  const itemEls = mediaItems.map((m, i) => {
    const itemDiv = document.createElement('div');
    itemDiv.className = 'gallery-item' + (i === 0 ? ' active' : '');
    viewport.appendChild(itemDiv);
    if (i === 0) renderMediaInto(itemDiv, m, project);
    return itemDiv;
  });

  gallery.appendChild(viewport);
  gallery.appendChild(captionEl);

  if (mediaItems.length > 1) {
    const nav = document.createElement('div');
    nav.className = 'gallery-nav';

    const prevBtn = document.createElement('button');
    prevBtn.className = 'gallery-btn';
    prevBtn.innerHTML = '&#8249;';
    prevBtn.setAttribute('aria-label', 'Previous media');

    const dotsWrap = document.createElement('div');
    dotsWrap.className = 'gallery-dots';
    const dotEls = mediaItems.map((_, i) => {
      const dot = document.createElement('button');
      dot.className = 'gallery-dot' + (i === 0 ? ' active' : '');
      dot.setAttribute('aria-label', `Go to media ${i + 1}`);
      dot.addEventListener('click', () => goTo(i));
      dotsWrap.appendChild(dot);
      return dot;
    });

    const nextBtn = document.createElement('button');
    nextBtn.className = 'gallery-btn';
    nextBtn.innerHTML = '&#8250;';
    nextBtn.setAttribute('aria-label', 'Next media');

    function goTo(index) {
      itemEls[current].classList.remove('active');
      dotEls[current].classList.remove('active');
      current = (index + mediaItems.length) % mediaItems.length;
      itemEls[current].classList.add('active');
      dotEls[current].classList.add('active');
      captionEl.textContent = mediaItems[current].caption || '';

      if (!itemEls[current].dataset.rendered) {
        renderMediaInto(itemEls[current], mediaItems[current], project);
      }
    }

    prevBtn.addEventListener('click', () => goTo(current - 1));
    nextBtn.addEventListener('click', () => goTo(current + 1));

    nav.appendChild(prevBtn);
    nav.appendChild(dotsWrap);
    nav.appendChild(nextBtn);
    gallery.appendChild(nav);
  }

  return gallery;
}

function renderMediaInto(container, m, project) {
  container.dataset.rendered = 'true';

  switch (m.type) {
    case 'image': {
      const img = document.createElement('img');
      img.src = m.src;
      img.alt = m.caption || project.title;
      container.appendChild(img);
      break;
    }
    case 'video-local': {
      const video = document.createElement('video');
      video.src = m.src;
      video.controls = true;
      video.playsInline = true;
      container.appendChild(video);
      break;
    }
    case 'video-youtube': {
      const wrap = document.createElement('div');
      wrap.className = 'youtube-wrap';
      const iframe = document.createElement('iframe');
      iframe.src = m.src;
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      wrap.appendChild(iframe);
      container.appendChild(wrap);
      break;
    }
    case 'stl': {
      const id = 'modal-stl-' + Math.random().toString(36).slice(2, 9);
      const wrap = document.createElement('div');
      wrap.id = id;
      wrap.className = 'gallery-stl';
      container.appendChild(wrap);
      requestAnimationFrame(() => {
        import('./stlShow.js').then(mod => mod.showSTL(id, m.src));
      });
      break;
    }
    case 'sketchfab': {
      const wrap = document.createElement('div');
      wrap.className = 'gallery-embed';
      const iframe = document.createElement('iframe');
      iframe.src = m.src;
      iframe.className = 'gallery-iframe';
      iframe.allow = 'autoplay; fullscreen; xr-spatial-tracking';
      wrap.appendChild(iframe);
      container.appendChild(wrap);
      break;
    }
    case 'pcb-iframe': {
      container.appendChild(buildPcbViewer(m, project, 'gallery-embed', { urgent: true }));
      break;
    }
    case 'iframe': {
      const wrap = document.createElement('div');
      wrap.className = 'gallery-embed';
      const iframe = document.createElement('iframe');
      iframe.src = m.src;
      iframe.className = 'gallery-iframe';
      wrap.appendChild(iframe);
      container.appendChild(wrap);
      break;
    }
    default:
      break;
  }
}

/* =========================================================
   Local-only Add / Edit Project tooling
   - Only active when the site is opened on localhost via
     `python serve.py` — the buttons don't exist at all on
     the deployed (GitHub Pages) site.
   - A near-invisible dot in the bottom-right corner of the
     page (add a new project) and of every project card (edit
     that project).
   - Saving POSTs the updated projects array to /api/projects,
     which serve.py writes straight to projects/projects.json
     on disk. Changes stay local until you commit + push.
========================================================= */
const IS_LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

const TOOL_ICON_NAMES = [
  '3DPrinting', 'Arduino', 'CPlusPlus', 'CSS3', 'CSV',
  'Firebase', 'Fusion360', 'HTML5', 'Java', 'JavaScript',
  'Keras', 'Matplotlib', 'NumPy', 'OpenAI', 'OpenCV',
  'Pandas', 'PCBDesign', 'PyTorch', 'Python', 'ROS',
  'Soldering', 'Swift', 'TensorFlow', 'Xcode', 'scikit-learn',
  // ECE / embedded / robotics additions
  'KiCad', 'Altium', 'EagleCAD', 'JetsonNano', 'IsaacSim',
  'RaspberryPi', 'STM32', 'ESP32', 'MATLAB', 'SolidWorks',
  'Multisim', 'Linux', 'Git'
];

// A few tools genuinely have no logo to source (protocols,
// generic instruments, or brands with no public icon) — these
// stay as plain text tags via the freeform tag input.
const SUGGESTED_TAGS = [
  'JLCPCB', 'Oscilloscope', 'I2C/SPI', 'FreeRTOS'
];

const MEDIA_TYPE_OPTIONS = [
  { value: 'image', label: 'Image', placeholder: '/assets/images/my-project.jpg' },
  { value: 'video-local', label: 'Video (local .mp4)', placeholder: '/assets/videos/demo.mp4' },
  { value: 'video-youtube', label: 'YouTube embed', placeholder: 'https://www.youtube.com/embed/VIDEO_ID' },
  { value: 'stl', label: 'STL 3D model', placeholder: '/assets/models/part.stl' },
  { value: 'sketchfab', label: 'Sketchfab embed', placeholder: 'https://sketchfab.com/models/MODEL_ID/embed' },
  { value: 'pcb-iframe', label: 'PCB design / web embed', placeholder: 'https://your-pcb-viewer-url.com' },
];

function initAddProjectFab() {
  if (!IS_LOCAL) return; // editing tools only exist on localhost
  const fab = document.createElement('button');
  fab.className = 'fab-add';
  fab.setAttribute('aria-label', 'Owner tools');
  fab.addEventListener('click', () => openProjectForm());
  document.body.appendChild(fab);
}

// Tiny edit dot attached to the bottom-right corner of a project card.
function attachEditBubble(cardEl, project) {
  if (!IS_LOCAL) return; // editing tools only exist on localhost
  cardEl.style.position = cardEl.style.position || 'relative';
  const dot = document.createElement('button');
  dot.className = 'edit-bubble';
  dot.setAttribute('aria-label', 'Edit this project');
  dot.addEventListener('click', e => {
    e.stopPropagation();
    openProjectForm(project);
  });
  cardEl.appendChild(dot);
}

function field(labelText, inputEl, inline) {
  const group = document.createElement('div');
  group.className = 'form-group' + (inline ? ' form-row-inline' : '');
  const label = document.createElement('label');
  label.textContent = labelText;
  if (inputEl.id) label.htmlFor = inputEl.id;
  if (inline) {
    group.appendChild(inputEl);
    group.appendChild(label);
  } else {
    group.appendChild(label);
    group.appendChild(inputEl);
  }
  return group;
}

function addMediaEntry(container, prefill) {
  const entry = document.createElement('div');
  entry.className = 'media-entry';

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'remove-media';
  removeBtn.innerHTML = '&#10005;';
  removeBtn.setAttribute('aria-label', 'Remove this media item');
  removeBtn.addEventListener('click', () => entry.remove());

  const typeSelect = document.createElement('select');
  typeSelect.className = 'media-type-select';
  MEDIA_TYPE_OPTIONS.forEach(opt => {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    typeSelect.appendChild(o);
  });
  if (prefill && prefill.type) typeSelect.value = prefill.type;

  const srcInput = document.createElement('input');
  srcInput.type = 'text';
  srcInput.className = 'media-src-input';
  srcInput.placeholder = MEDIA_TYPE_OPTIONS[0].placeholder;
  if (prefill && prefill.src) srcInput.value = prefill.src;

  typeSelect.addEventListener('change', () => {
    const opt = MEDIA_TYPE_OPTIONS.find(o => o.value === typeSelect.value);
    srcInput.placeholder = opt ? opt.placeholder : 'URL or file path';
  });

  const captionInput = document.createElement('input');
  captionInput.type = 'text';
  captionInput.className = 'media-caption-input';
  captionInput.placeholder = 'Caption (optional)';
  if (prefill && prefill.caption) captionInput.value = prefill.caption;

  entry.appendChild(removeBtn);
  entry.appendChild(typeSelect);
  entry.appendChild(srcInput);
  entry.appendChild(captionInput);
  container.appendChild(entry);
}

// POSTs the full updated projects array to the local dev server
// (serve.py), which writes it to projects/projects.json on disk.
// Returns a promise that resolves on success.
function saveProjectsToDisk(updatedArray) {
  return fetch('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updatedArray),
  }).then(async r => {
    const res = await r.json().catch(() => ({}));
    if (!r.ok || !res.ok) throw new Error(res.error || `Server responded ${r.status}`);
    return res;
  });
}

/* -------------------------------------------------------
   Shared Add / Edit project form.
   Pass an existing project object to pre-fill it for editing;
   call with no arguments to create a brand new one.
------------------------------------------------------- */
function openProjectForm(existingProject) {
  const isEdit = !!existingProject;
  const card = openOverlayShell('add-modal-card');
  card.appendChild(buildModalHeader({ title: isEdit ? 'Edit Project' : '+ New Project' }));

  const body = document.createElement('div');
  body.className = 'modal-body';

  const form = document.createElement('div');
  form.className = 'add-form';

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.placeholder = 'e.g. Autonomous Line-Following Robot';
  if (isEdit) titleInput.value = existingProject.title || '';
  form.appendChild(field('Title *', titleInput));

  const dateRow = document.createElement('div');
  dateRow.className = 'form-grid-2';
  const dateInput = document.createElement('input');
  dateInput.type = 'text';
  dateInput.placeholder = 'e.g. Spring 2026 or 2026';
  if (isEdit) dateInput.value = existingProject.date || '';
  dateRow.appendChild(field('Date', dateInput));
  const roleInput = document.createElement('input');
  roleInput.type = 'text';
  roleInput.placeholder = 'e.g. Personal Project';
  if (isEdit) roleInput.value = existingProject.role || '';
  dateRow.appendChild(field('Role / Context', roleInput));
  form.appendChild(dateRow);

  const priorityInput = document.createElement('input');
  priorityInput.type = 'number';
  priorityInput.min = '1';
  priorityInput.placeholder = 'Leave blank for automatic (newest first)';
  if (isEdit && Number.isFinite(existingProject.priority)) priorityInput.value = existingProject.priority;
  form.appendChild(field('Priority (1 = shown first, pushes everything else down)', priorityInput));

  const summaryInput = document.createElement('textarea');
  summaryInput.placeholder = 'Short 1-2 sentence summary shown on project cards...';
  if (isEdit) summaryInput.value = existingProject.summary || '';
  form.appendChild(field('Summary (card preview)', summaryInput));

  const descriptionInput = document.createElement('textarea');
  descriptionInput.placeholder = 'Full write-up shown when someone opens the project...';
  if (isEdit) descriptionInput.value = existingProject.description || '';
  form.appendChild(field('Full Description (popup)', descriptionInput));

  const linkRow = document.createElement('div');
  linkRow.className = 'form-grid-2';
  const linkInput = document.createElement('input');
  linkInput.type = 'text';
  linkInput.placeholder = 'https://...';
  if (isEdit) linkInput.value = existingProject.link || '';
  linkRow.appendChild(field('External Link URL', linkInput));
  const linkLabelInput = document.createElement('input');
  linkLabelInput.type = 'text';
  linkLabelInput.placeholder = 'e.g. View on GitHub';
  if (isEdit) linkLabelInput.value = existingProject.linkLabel || '';
  linkRow.appendChild(field('Link Button Label', linkLabelInput));
  form.appendChild(linkRow);

  const featuredChk = document.createElement('input');
  featuredChk.type = 'checkbox';
  featuredChk.id = 'ap-featured';
  if (isEdit) featuredChk.checked = !!existingProject.featured;
  form.appendChild(field('Feature this project at the top', featuredChk, true));

  // Category — "board" routes a project into the dedicated Board Designs
  // showcase instead of the normal top/gallery lists.
  const categorySelect = document.createElement('select');
  ['', 'board'].forEach(val => {
    const o = document.createElement('option');
    o.value = val;
    o.textContent = val === 'board' ? 'Board design (PCB showcase)' : 'General project';
    categorySelect.appendChild(o);
  });
  if (isEdit && existingProject.category) categorySelect.value = existingProject.category;
  form.appendChild(field('Section', categorySelect));

  // Hook — short one-liner shown on the collapsed board tile.
  const hookInput = document.createElement('input');
  hookInput.type = 'text';
  hookInput.placeholder = 'One punchy line shown on the collapsed board tile...';
  if (isEdit) hookInput.value = existingProject.hook || '';
  form.appendChild(field('Board hook (board designs only)', hookInput));

  // Curated icon-backed tools
  const existingTools = (isEdit && existingProject.tools) || [];
  const toolsGroup = document.createElement('div');
  toolsGroup.className = 'form-group';
  const toolsLabel = document.createElement('label');
  toolsLabel.textContent = 'Tools & Technologies (with icons)';
  toolsGroup.appendChild(toolsLabel);
  const toolsGrid = document.createElement('div');
  toolsGrid.className = 'tools-checkbox-grid';
  TOOL_ICON_NAMES.forEach(tool => {
    const wrap = document.createElement('label');
    wrap.className = 'tool-check';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.value = tool + '.svg';
    if (existingTools.includes(tool + '.svg')) chk.checked = true;
    const img = document.createElement('img');
    img.src = `/assets/images/tools/${tool}.svg`;
    img.alt = tool;
    wrap.appendChild(chk);
    wrap.appendChild(img);
    wrap.appendChild(document.createTextNode(tool));
    toolsGrid.appendChild(wrap);
  });
  toolsGroup.appendChild(toolsGrid);
  form.appendChild(toolsGroup);

  // Freeform tags
  const tagsGroup = document.createElement('div');
  tagsGroup.className = 'form-group';
  const tagsLabel = document.createElement('label');
  tagsLabel.textContent = 'Other Tools / Tags (no icon needed — e.g. KiCad, Jetson Nano, IsaacSim)';
  tagsGroup.appendChild(tagsLabel);

  const customTags = existingTools.filter(t => !t.endsWith('.svg'));
  const tagsListEl = document.createElement('div');
  tagsListEl.className = 'custom-tags-list';

  function renderTagChips() {
    tagsListEl.innerHTML = '';
    customTags.forEach((tag, i) => {
      const chip = document.createElement('span');
      chip.className = 'custom-tag-chip';
      chip.appendChild(document.createTextNode(tag));
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.innerHTML = '&#10005;';
      removeBtn.addEventListener('click', () => {
        customTags.splice(i, 1);
        renderTagChips();
      });
      chip.appendChild(removeBtn);
      tagsListEl.appendChild(chip);
    });
  }
  renderTagChips();

  const tagsRow = document.createElement('div');
  tagsRow.className = 'custom-tags-row';
  const tagInput = document.createElement('input');
  tagInput.type = 'text';
  tagInput.placeholder = 'Type a tool name and press Add...';
  const tagAddBtn = document.createElement('button');
  tagAddBtn.type = 'button';
  tagAddBtn.textContent = 'Add';

  function addTag(value) {
    const v = (value || tagInput.value).trim();
    if (!v || customTags.includes(v)) return;
    customTags.push(v);
    renderTagChips();
    tagInput.value = '';
    tagInput.focus();
  }

  tagAddBtn.addEventListener('click', () => addTag());
  tagInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag();
    }
  });

  tagsRow.appendChild(tagInput);
  tagsRow.appendChild(tagAddBtn);
  tagsGroup.appendChild(tagsRow);

  const suggestWrap = document.createElement('div');
  suggestWrap.className = 'custom-tags-list';
  suggestWrap.style.marginTop = '0.6rem';
  SUGGESTED_TAGS.forEach(tag => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'custom-tag-chip';
    chip.style.cursor = 'pointer';
    chip.textContent = '+ ' + tag;
    chip.addEventListener('click', () => addTag(tag));
    suggestWrap.appendChild(chip);
  });
  tagsGroup.appendChild(suggestWrap);
  tagsGroup.appendChild(tagsListEl);
  form.appendChild(tagsGroup);

  // Media items
  const mediaGroup = document.createElement('div');
  mediaGroup.className = 'form-group';
  const mediaLabel = document.createElement('label');
  mediaLabel.textContent = 'Media (images, videos, 3D models, PCB embeds...)';
  mediaGroup.appendChild(mediaLabel);

  const mediaEntries = document.createElement('div');
  mediaEntries.className = 'media-entries';
  mediaGroup.appendChild(mediaEntries);

  const addMediaBtn = document.createElement('button');
  addMediaBtn.type = 'button';
  addMediaBtn.className = 'add-media-btn';
  addMediaBtn.textContent = '+ Add Media Item';
  addMediaBtn.addEventListener('click', () => addMediaEntry(mediaEntries));
  mediaGroup.appendChild(addMediaBtn);
  form.appendChild(mediaGroup);

  if (isEdit && existingProject.media && existingProject.media.length) {
    existingProject.media.forEach(m => addMediaEntry(mediaEntries, m));
  } else {
    addMediaEntry(mediaEntries);
  }

  // Generate / copy / submit
  const genBtn = document.createElement('button');
  genBtn.type = 'button';
  genBtn.className = 'gen-json-btn';
  genBtn.textContent = 'Generate JSON';

  const jsonOutput = document.createElement('pre');
  jsonOutput.className = 'json-output';
  jsonOutput.style.display = 'none';

  const actionRow = document.createElement('div');
  actionRow.style.display = 'none';
  actionRow.style.gap = '0.6rem';
  actionRow.style.flexWrap = 'wrap';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'copy-btn';
  copyBtn.textContent = 'Copy JSON';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'gen-json-btn';
  saveBtn.textContent = isEdit ? 'Save Changes' : 'Add Project';

  let lastGenerated = null;

  function buildProjectObject() {
    const selectedTools = Array.from(toolsGrid.querySelectorAll('input[type="checkbox"]:checked')).map(c => c.value);
    const mediaRows = Array.from(mediaEntries.querySelectorAll('.media-entry'));
    const media = mediaRows.map(row => {
      const type = row.querySelector('.media-type-select').value;
      const src = row.querySelector('.media-src-input').value.trim();
      const caption = row.querySelector('.media-caption-input').value.trim();
      const item = { type, src };
      if (caption) item.caption = caption;
      return item;
    }).filter(m => m.src);

    const obj = {
      title: titleInput.value.trim() || 'Untitled Project',
    };
    if (dateInput.value.trim()) obj.date = dateInput.value.trim();
    if (roleInput.value.trim()) obj.role = roleInput.value.trim();
    if (priorityInput.value.trim() !== '' && Number.isFinite(Number(priorityInput.value))) {
      obj.priority = Number(priorityInput.value);
    }
    if (featuredChk.checked) obj.featured = true;
    if (categorySelect.value) obj.category = categorySelect.value;
    if (hookInput.value.trim()) obj.hook = hookInput.value.trim();
    if (summaryInput.value.trim()) obj.summary = summaryInput.value.trim();
    if (descriptionInput.value.trim()) obj.description = descriptionInput.value.trim();
    if (linkInput.value.trim()) obj.link = linkInput.value.trim();
    if (linkLabelInput.value.trim()) obj.linkLabel = linkLabelInput.value.trim();

    const allTools = [...selectedTools, ...customTags];
    if (allTools.length) obj.tools = allTools;
    obj.media = media;
    return obj;
  }

  genBtn.addEventListener('click', () => {
    lastGenerated = buildProjectObject();
    jsonOutput.textContent = JSON.stringify(lastGenerated, null, 2);
    jsonOutput.style.display = 'block';
    actionRow.style.display = 'flex';
  });

  copyBtn.addEventListener('click', () => {
    navigator.clipboard.writeText(jsonOutput.textContent).then(() => {
      copyBtn.textContent = 'Copied!';
      setTimeout(() => { copyBtn.textContent = 'Copy JSON'; }, 1800);
    });
  });

  saveBtn.addEventListener('click', () => {
    const obj = buildProjectObject();
    const updated = rawProjects.slice();

    if (isEdit) {
      const idx = updated.findIndex(p => p.title === existingProject.title);
      if (idx === -1) {
        note.textContent = `⚠️ Could not find a project titled "${existingProject.title}" to update.`;
        return;
      }
      updated[idx] = obj;
    } else {
      updated.push(obj);
    }

    saveBtn.disabled = true;
    saveBtn.textContent = 'Saving...';
    saveProjectsToDisk(updated)
      .then(() => {
        saveBtn.textContent = '✔ Saved!';
        note.textContent = 'Saved to projects/projects.json. Reloading...';
        setTimeout(() => location.reload(), 700);
      })
      .catch(err => {
        saveBtn.disabled = false;
        saveBtn.textContent = isEdit ? 'Save Changes' : 'Add Project';
        note.textContent = `⚠️ Save failed: ${err.message}. Are you running the site with "python serve.py"? (Other servers like Live Server can't save files.)`;
      });
  });

  actionRow.appendChild(copyBtn);
  actionRow.appendChild(saveBtn);
  actionRow.style.display = 'flex';

  const note = document.createElement('p');
  note.className = 'form-note';
  note.textContent = 'Saves directly to projects/projects.json on your computer (requires the site to be running via "python serve.py"). Changes stay local until you commit and push to GitHub.';

  form.appendChild(genBtn);
  form.appendChild(jsonOutput);
  form.appendChild(actionRow);
  form.appendChild(note);

  body.appendChild(form);
  card.appendChild(body);
}

initAddProjectFab();
