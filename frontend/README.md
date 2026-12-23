# CineMatch frontend

From `frontend`, run `npm ci` and `npm run dev`. On Windows PowerShell, use `npm.cmd` if the PowerShell shim is unavailable. Vite forwards `/api` requests and WebSocket connections to the local backend on port 8000. Production hosting needs a reverse proxy for `/api` and a single-page application fallback to `index.html`.

Run `node --test` to test the frontend and `npm run build` to create the production bundle.

## Main flows

- **Subscriptions.** `/subscription` loads plans from the API. Selecting a plan opens `/payment/:checkoutId`, where the user can confirm or cancel the demo payment. When checkout starts from the player, the user can return to playback after confirmation.
- **Friends.** Signed-in users can open `/friends` to find users by ID, send requests, and manage incoming and outgoing requests. The user's own ID appears on the profile and friends pages.
- **Session handling.** Each tab holds its bearer token in `sessionStorage`. Scripts running on the same origin can access it. If logout fails because the server is unavailable, the browser clears the local session and the server session expires separately.
- **Playback.** The player loads authorized Premium videos into memory before playback. This works best with short MP4 files. A separate playback position is stored for each episode.
- **Assistant.** Messages are held in page state, and each request is handled independently.
