// Puts the home page (landing/index.html) at the site root; the app itself is built into dist/app/.
import { copyFileSync, mkdirSync } from 'node:fs';
mkdirSync('dist', { recursive: true });
copyFileSync('landing/index.html', 'dist/index.html');
console.log('home page → dist/index.html, app → dist/app/');
