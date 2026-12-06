# withpopcorn

A responsive movie and TV discovery website powered by Watchmode and OMDb. It includes popular-title discovery, search, title details, IMDb ratings, cast information, and regional streaming links.

## Requirements

- Node.js 18 or newer (Node.js 20 LTS recommended)
- A Watchmode API key
- An OMDb API key (optional; adds IMDb rating, full plot, actors, director and other metadata)

## Windows setup (PowerShell or VS Code terminal)

1. Extract `withpopcorn-ready.zip` into a folder, for example `E:\withpopcorn`.
2. Open **the extracted folder that directly contains `package.json`** in VS Code. Do not open its parent folder.
3. In the VS Code terminal, run:

   ```powershell
   npm.cmd install
   ```

4. In the same folder, copy `.env.example` and name the copy `.env`.
5. Open `.env` and paste your own keys after the `=` signs:

   ```env
   WATCHMODE_API_KEY=your_watchmode_key
   OMDB_API_KEY=your_omdb_key
   WATCHMODE_REGION=IN
   PORT=3000
   ```

   Keep the keys private. Do not paste them into chat or upload `.env` publicly. OMDb is optional; Watchmode is required.

6. Start the website:

   ```powershell
   npm.cmd start
   ```

7. Open `http://localhost:3000` in your browser. Keep the terminal window open while using the site. Press `Ctrl+C` in the terminal to stop it.

## Troubleshooting

- **ENOENT / package.json not found:** the terminal is in the wrong folder. Run `dir` and confirm `package.json` is listed. If it is not, use VS Code → File → Open Folder and select the extracted folder containing `package.json`.
- **API key error:** check spelling and remove extra spaces in `.env`; restart the server after changing it.
- **403 / plan access:** Watchmode free accounts may have limited sample data and endpoint access. Check your Watchmode account plan and quota; the website cannot bypass plan restrictions.
- **429 / quota:** wait for quota reset or review your API plan.
- **No streaming options:** the title may not have a reported provider in the selected country. Change `WATCHMODE_REGION` only to a region enabled on your Watchmode plan.

## API behavior

- Watchmode requests are made from the Node.js server. The Watchmode key is sent in the `X-API-Key` header and is not exposed to the browser.
- OMDb requests are also server-side. OMDb enriches Watchmode results when an IMDb ID is available.
- The app does not host or play films. Streaming buttons open provider pages returned by Watchmode.
- Results are cached in memory for five minutes to reduce repeat API calls.
- API plans, credits, provider coverage and country availability are controlled by Watchmode and OMDb, not by this project.
