const WATCHMODE_BASE = 'https://api.watchmode.com/v1';
const OMDB_BASE = 'https://www.omdbapi.com/';
const REGION = (process.env.WATCHMODE_REGION || 'IN').toUpperCase();
const cache = new Map();
const CACHE_MS = 5 * 60 * 1000;

function cached(key, task) {
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return Promise.resolve(hit.value);
  return task().then(value => {
    cache.set(key, { value, until: Date.now() + CACHE_MS });
    if (cache.size > 300) for (const [k, v] of cache) if (v.until <= Date.now()) cache.delete(k);
    return value;
  });
}

async function requestJson(url, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { headers, signal: controller.signal });
    const raw = await response.text();
    let data;
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw.slice(0, 300) }; }
    if (!response.ok) {
      const message = data.statusMessage || data.errorMessage || data.message || `API returned HTTP ${response.status}`;
      const error = new Error(message);
      error.status = response.status;
      if (response.status === 401 || response.status === 403) error.publicMessage = 'The API rejected this request. Check your Watchmode key and plan access in the .env file.';
      else if (response.status === 429) error.publicMessage = 'The API request limit or credit quota has been reached. Please try again later or check your API plan.';
      else error.publicMessage = `Watchmode API error: ${message}`;
      throw error;
    }
    if (data && data.success === false) {
      const error = new Error(data.errorMessage || data.statusMessage || 'The API could not complete the request.');
      error.publicMessage = error.message;
      throw error;
    }
    return data;
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeout = new Error('The API took too long to respond. Please try again.');
      timeout.publicMessage = timeout.message;
      throw timeout;
    }
    throw error;
  } finally { clearTimeout(timer); }
}

function watchmode(pathname, params = {}) {
  if (!process.env.WATCHMODE_API_KEY || process.env.WATCHMODE_API_KEY.includes('PASTE_')) {
    const error = new Error('Add your Watchmode API key to the .env file, then restart the server.');
    error.status = 503; error.publicMessage = error.message; throw error;
  }
  const url = new URL(`${WATCHMODE_BASE}${pathname}`);
  for (const [key, value] of Object.entries(params)) if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  return requestJson(url, { 'X-API-Key': process.env.WATCHMODE_API_KEY, 'Accept': 'application/json' });
}

function normalizeTitle(item) {
  return {
    id: item.id,
    title: item.title || item.name || 'Untitled',
    year: item.year || (item.release_date ? String(item.release_date).slice(0, 4) : ''),
    type: item.type || item.tmdb_type || '',
    poster: item.poster || item.image_url || item.poster_url || '',
    backdrop: item.backdrop || item.backdrop_url || '',
    imdbId: item.imdb_id || '',
    imdbRating: item.user_rating ?? item.imdb_rating ?? null,
    overview: item.plot_overview || item.overview || ''
  };
}

async function getOmdb(imdbId) {
  if (!imdbId || !process.env.OMDB_API_KEY || process.env.OMDB_API_KEY.includes('PASTE_')) return null;
  try {
    const url = new URL(OMDB_BASE);
    url.searchParams.set('i', imdbId); url.searchParams.set('plot', 'full'); url.searchParams.set('apikey', process.env.OMDB_API_KEY);
    const data = await requestJson(url);
    return data.Response === 'True' ? data : null;
  } catch { return null; }
}

// Watchmode's lightweight list endpoint does not include poster artwork.
// Use the IMDb ID returned by Watchmode to ask OMDb for its poster, then
// fall back to Watchmode's full title details if OMDb has no poster.
async function addPosters(titles) {
  const results = titles.slice();
  let next = 0;
  const worker = async () => {
    while (next < results.length) {
      const index = next++;
      const item = results[index];
      if (item.poster) continue;
      let poster = '';
      if (item.imdbId) {
        const omdb = await getOmdb(item.imdbId);
        if (omdb && omdb.Poster && omdb.Poster !== 'N/A') poster = omdb.Poster;
      }
      if (!poster && item.id) {
        try {
          const details = await watchmode(`/title/${item.id}/details/`);
          poster = details.posterLarge || details.posterMedium || details.poster || '';
        } catch { /* Keep the styled placeholder if artwork is unavailable. */ }
      }
      results[index] = { ...item, poster };
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, results.length) }, worker));
  return results;
}

async function getHome() {
  return cached(`home:${REGION}`, async () => {
    const data = await watchmode('/list-titles/', { types: 'movie,tv_series', regions: REGION, sort_by: 'popularity_desc', limit: 24, page: 1 });
    const titles = Array.isArray(data.titles) ? data.titles : Array.isArray(data) ? data : [];
    return { titles: await addPosters(titles.map(normalizeTitle)), region: REGION };
  });
}

async function searchTitles(query) {
  return cached(`search:${query.toLowerCase()}:${REGION}`, async () => {
    const data = await watchmode('/search/', { search_field: 'name', search_value: query, types: 'movie,tv' });
    const items = Array.isArray(data) ? data : (data.title_results || data.results || data.titles || []);
    const titles = items.filter(x => x.result_type !== 'person' && x.type !== 'person').slice(0, 30).map(normalizeTitle).filter(x => x.id);
    return addPosters(titles);
  });
}

async function getTitle(id) {
  return cached(`title:${id}:${REGION}`, async () => {
    const [details, sources] = await Promise.all([
      watchmode(`/title/${id}/details/`, { append_to_response: 'cast-crew' }),
      watchmode(`/title/${id}/sources/`, { regions: REGION }).catch(() => [])
    ]);
    const imdbId = details.imdb_id || '';
    const omdb = await getOmdb(imdbId);
    const castCrew = details.cast || details.cast_crew || details.credits || {};
    const cast = Array.isArray(castCrew) ? castCrew : (castCrew.cast || castCrew.actors || []);
    const sourceList = Array.isArray(sources) ? sources : (sources.sources || []);
    return {
      ...normalizeTitle(details),
      overview: details.plot_overview || details.overview || (omdb && omdb.Plot !== 'N/A' ? omdb.Plot : ''),
      runtime: details.runtime_minutes || details.runtime || (omdb && omdb.Runtime) || '',
      genres: details.genre_names || details.genres || (omdb && omdb.Genre ? omdb.Genre.split(', ') : []),
      imdbId,
      imdbRating: (omdb && omdb.imdbRating && omdb.imdbRating !== 'N/A') ? omdb.imdbRating : (details.user_rating ?? details.imdb_rating ?? null),
      imdbVotes: omdb && omdb.imdbVotes !== 'N/A' ? omdb.imdbVotes : '',
      rated: (omdb && omdb.Rated !== 'N/A' ? omdb.Rated : details.us_rating || ''),
      director: (omdb && omdb.Director !== 'N/A' ? omdb.Director : details.director || ''),
      writer: omdb && omdb.Writer !== 'N/A' ? omdb.Writer : '',
      actors: (omdb && omdb.Actors !== 'N/A' ? omdb.Actors.split(',').map(x => x.trim()) : cast.slice(0, 12).map(x => x.name || x.person_name).filter(Boolean)),
      poster: (omdb && omdb.Poster && omdb.Poster !== 'N/A') ? omdb.Poster : normalizeTitle(details).poster,
      backdrop: details.backdrop || details.backdrop_url || '',
      language: omdb && omdb.Language !== 'N/A' ? omdb.Language : '',
      country: omdb && omdb.Country !== 'N/A' ? omdb.Country : '',
      awards: omdb && omdb.Awards !== 'N/A' ? omdb.Awards : '',
      sources: sourceList.map(s => ({ name: s.name || s.source_name || 'Streaming service', type: s.type || s.source_type || '', region: s.region || REGION, url: s.web_url || s.url || s.link || '', price: s.price || '', format: s.format || '' })).filter(s => s.url || s.name)
    };
  });
}

module.exports = { getHome, searchTitles, getTitle };
