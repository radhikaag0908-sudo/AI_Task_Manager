import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3001;
const distDir = path.resolve(__dirname, '..', 'dist');

const app = createApp({
  dbPath: process.env.DB_PATH || path.resolve(__dirname, 'data', 'tasks.db'),
  seed: false,
  staticDir: distDir
});

app.listen(PORT, () => {
  console.log(`TaskFlow AI server listening on http://localhost:${PORT}`);
});
