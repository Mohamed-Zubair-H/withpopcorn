require('dotenv').config();
const express = require('express');
const path = require('path');
const { getHome, searchTitles, getTitle } = require('./src/services');

const app = express();
const PORT = Number(process.env.PORT || 3000);
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, watchmodeConfigured: Boolean(process.env.WATCHMODE_API_KEY && !process.env.WATCHMODE_API_KEY.includes('PASTE_')), omdbConfigured: Boolean(process.env.OMDB_API_KEY && !process.env.OMDB_API_KEY.includes('PASTE_')), region: process.env.WATCHMODE_REGION || 'IN' });
});
app.get('/api/home', async (_req, res) => {
  try { res.json(await getHome()); }
  catch (error) { res.status(error.status || 502).json({ error: error.publicMessage || error.message || 'Could not load titles.' }); }
});
app.get('/api/search', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.status(400).json({ error: 'Enter at least 2 characters to search.' });
  if (q.length > 100) return res.status(400).json({ error: 'Search is too long.' });
  try { res.json({ results: await searchTitles(q) }); }
  catch (error) { res.status(error.status || 502).json({ error: error.publicMessage || error.message || 'Search failed.' }); }
});
app.get('/api/title/:id', async (req, res) => {
  if (!/^\d{1,12}$/.test(req.params.id)) return res.status(400).json({ error: 'Invalid title ID.' });
  try { res.json(await getTitle(req.params.id)); }
  catch (error) { res.status(error.status || 502).json({ error: error.publicMessage || error.message || 'Could not load title details.' }); }
});
app.get('*', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, () => console.log(`withpopcorn is running at http://localhost:${PORT}`));
