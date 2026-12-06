const grid = document.getElementById('movieGrid');
const statusBox = document.getElementById('status');
const searchForm = document.getElementById('searchForm');
const searchInput = document.getElementById('searchInput');
const modal = document.getElementById('modalBackdrop');
const detailContent = document.getElementById('detailContent');
let currentTitles = [];
let activeFilter = '';

document.getElementById('year').textContent = new Date().getFullYear();

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
}
function safeUrl(value) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? url.href : ''; }
  catch { return ''; }
}
function setStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.className = isError ? 'status error' : 'status';
  statusBox.hidden = !message;
}
function titleCard(item) {
  const poster = safeUrl(item.poster);
  const rating = item.imdbRating && Number.isFinite(Number(item.imdbRating)) ? `<span class="rating">★ ${escapeHtml(Number(item.imdbRating).toFixed(1))}</span>` : '';
  return `<article class="movie-card" data-id="${escapeHtml(item.id)}" tabindex="0" role="button" aria-label="View ${escapeHtml(item.title)} details"><div class="poster">${poster ? `<img src="${escapeHtml(poster)}" alt="${escapeHtml(item.title)} poster" loading="lazy" onerror="this.remove()">` : `<div class="poster-placeholder">${escapeHtml((item.title || '?').slice(0,1).toUpperCase())}</div>`}${rating}</div><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.year || 'Year unavailable')} · ${escapeHtml(item.type === 'tv_series' || item.type === 'tv' ? 'TV Series' : 'Movie')}</p></article>`;
}
function renderTitles(titles) {
  currentTitles = titles || [];
  const visible = activeFilter ? currentTitles.filter(x => activeFilter === 'movie' ? x.type === 'movie' : ['tv_series','tv'].includes(x.type)) : currentTitles;
  grid.innerHTML = visible.length ? visible.map(titleCard).join('') : '<div class="empty">No matching titles found. Try another search.</div>';
  grid.querySelectorAll('.movie-card').forEach(card => {
    const open = () => showDetails(card.dataset.id);
    card.addEventListener('click', open);
    card.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } });
  });
}
async function api(url) {
  const response = await fetch(url);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
async function loadHome() {
  document.getElementById('sectionTitle').textContent = 'Popular right now';
  document.getElementById('sectionEyebrow').textContent = 'HANDPICKED FOR YOUR NEXT NIGHT IN';
  setStatus('Loading titles…'); grid.innerHTML = '';
  try {
    const data = await api('/api/home');
    document.getElementById('regionPill').textContent = `INDIA · ${data.region || 'IN'}`;
    renderTitles(data.titles);
    setStatus(data.titles.length ? '' : 'No titles were returned by your Watchmode plan.');
  } catch (error) { setStatus(error.message, true); }
}
async function search(query) {
  document.getElementById('sectionTitle').textContent = `Results for “${query}”`;
  document.getElementById('sectionEyebrow').textContent = 'SEARCH THE MOVIE & TV CATALOG';
  setStatus('Searching…'); grid.innerHTML = '';
  try { const data = await api(`/api/search?q=${encodeURIComponent(query)}`); renderTitles(data.results); setStatus(data.results.length ? '' : 'No results found. Try a different title.'); }
  catch (error) { setStatus(error.message, true); }
}
async function showDetails(id) {
  if (!id) return;
  modal.hidden = false; document.body.style.overflow = 'hidden';
  detailContent.innerHTML = '<div class="detail-body"><p>Loading title information…</p></div>';
  try {
    const item = await api(`/api/title/${encodeURIComponent(id)}`);
    const poster = safeUrl(item.poster);
    const backdrop = safeUrl(item.backdrop);
    const rating = item.imdbRating && Number.isFinite(Number(item.imdbRating)) ? `★ ${Number(item.imdbRating).toFixed(1)} / 10` : 'IMDb rating unavailable';
    const genres = Array.isArray(item.genres) ? item.genres : (item.genres ? String(item.genres).split(',') : []);
    const sources = (item.sources || []).filter(s => safeUrl(s.url));
    const uniqueSources = [...new Map(sources.map(s => [`${s.name}|${s.url}`, s])).values()];
    detailContent.innerHTML = `<div class="detail-hero" ${backdrop ? `style="background-image:linear-gradient(90deg,#111620 10%,#111620d9 55%,#11162077),url('${escapeHtml(backdrop)}')"` : ''}>${poster ? `<img class="detail-poster" src="${escapeHtml(poster)}" alt="${escapeHtml(item.title)} poster">` : ''}<div class="detail-heading"><span class="eyebrow">${escapeHtml(item.type === 'tv_series' ? 'TV SERIES' : 'MOVIE')}</span><h2 id="detailTitle">${escapeHtml(item.title)}</h2><p>${escapeHtml(item.year || '')}${item.runtime ? ` · ${escapeHtml(item.runtime)}` : ''}${item.rated ? ` · ${escapeHtml(item.rated)}` : ''}</p><div class="facts"><span class="fact">${escapeHtml(rating)}</span>${item.imdbVotes ? `<span class="fact">${escapeHtml(item.imdbVotes)} votes</span>` : ''}${genres.slice(0,4).map(g => `<span class="fact">${escapeHtml(typeof g === 'string' ? g : g.name || '')}</span>`).join('')}</div></div></div><div class="detail-body"><h3>Overview</h3><p>${escapeHtml(item.overview || 'A synopsis is not available for this title.')}</p><h3>Cast & crew</h3><p>${item.actors?.length ? escapeHtml(item.actors.join(' · ')) : 'Cast information is not available.'}</p>${item.director ? `<p><strong>Director:</strong> ${escapeHtml(item.director)}</p>` : ''}${item.writer ? `<p><strong>Writer:</strong> ${escapeHtml(item.writer)}</p>` : ''}<h3>Where to watch in ${escapeHtml(item.sources?.[0]?.region || 'your region')}</h3>${uniqueSources.length ? `<div class="stream-list">${uniqueSources.map(s => `<a class="stream-link" href="${escapeHtml(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.name)} <span>↗</span></a>`).join('')}</div>` : '<p class="muted">No streaming links were returned for this title in your selected region. Availability can vary by country and subscription.</p>'}${item.awards ? `<h3>Awards</h3><p>${escapeHtml(item.awards)}</p>` : ''}${item.imdbId ? `<p><a class="stream-link" href="https://www.imdb.com/title/${escapeHtml(item.imdbId)}/" target="_blank" rel="noopener noreferrer">View on IMDb ↗</a></p>` : ''}</div>`;
  } catch (error) { detailContent.innerHTML = `<div class="detail-body"><h3>Could not load details</h3><p>${escapeHtml(error.message)}</p></div>`; }
}
function closeModal() { modal.hidden = true; document.body.style.overflow = ''; }
searchForm.addEventListener('submit', event => { event.preventDefault(); const query = searchInput.value.trim(); if (query.length >= 2) { activeFilter = ''; search(query); document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' }); } });
document.getElementById('modalClose').addEventListener('click', closeModal);
modal.addEventListener('click', event => { if (event.target === modal) closeModal(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeModal(); });
const navLinks = [...document.querySelectorAll('.nav a')];
function setActiveNav(activeLink) {
  navLinks.forEach(link => {
    const isActive = link === activeLink;
    link.classList.toggle('active', isActive);
    if (isActive) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
}
const discoverLink = navLinks.find(link => !link.hasAttribute('data-filter'));
discoverLink?.addEventListener('click', event => {
  event.preventDefault();
  activeFilter = '';
  setActiveNav(discoverLink);
  loadHome();
  document.getElementById('discover').scrollIntoView({ behavior: 'smooth' });
});
document.querySelectorAll('[data-filter]').forEach(link => link.addEventListener('click', event => {
  event.preventDefault();
  activeFilter = link.dataset.filter;
  setActiveNav(link);
  document.getElementById('sectionTitle').textContent = activeFilter === 'movie' ? 'Movies' : 'TV shows';
  document.getElementById('sectionEyebrow').textContent = activeFilter === 'movie' ? 'EXPLORE MOVIES' : 'EXPLORE TV SERIES';
  renderTitles(currentTitles);
  document.getElementById('catalog').scrollIntoView({ behavior: 'smooth' });
}));
loadHome();
