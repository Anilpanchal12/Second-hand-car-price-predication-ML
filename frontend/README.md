# Frontend

The React/Vite client reads its API origin from `.env`:

```env
VITE_API_URL=http://localhost:8000
```

## Run locally

```powershell
npm install
npm run dev
```

Open the URL Vite prints (normally `http://localhost:5173`). Start the backend first so the client can load trained-model dropdown options from `GET /options`.

To create an optimized production build:

```powershell
npm run build
```

For a deployed frontend, set `VITE_API_URL` to the deployed API URL before building. Set the matching frontend origin in the backend's `FRONTEND_ORIGINS` environment variable.
