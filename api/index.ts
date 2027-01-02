import { createApp } from '../server/app.js';

// Vercel Function entry. Static files are served from dist/ by Vercel, and
// vercel.json sends /api/* and /healthz here.
export default createApp();
