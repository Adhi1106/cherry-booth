import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { defineConfig } from 'vite';

function listFiles(directory) {
  return readdirSync(directory).flatMap(name => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

// Files fetched on demand (theme fonts) or never by the app (social image, licences) are
// left out of the precache. The worker still caches the on-demand ones on first use.
const notPrecached = [/^sw\.js$/, /^og\.png$/, /\.txt$/, /^fonts\/themes\//, /^index\.html$/];

// Writes dist/sw.js with the list of built files and a version derived from their contents.
function serviceWorker() {
  let outDir = 'dist';
  return {
    name: 'cherry-booth-service-worker',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const hash = createHash('sha256');
      const files = [];
      for (const path of listFiles(outDir).sort()) {
        const name = relative(outDir, path).split(sep).join('/');
        if (name === 'sw.js') continue;
        hash.update(name).update(readFileSync(path));
        if (!notPrecached.some(pattern => pattern.test(name))) files.push(`/${name}`);
      }
      const template = readFileSync(new URL('./build/sw-template.js', import.meta.url), 'utf8');
      writeFileSync(join(outDir, 'sw.js'), template
        .replace('__VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__FILES__', JSON.stringify(['/', ...files])));
    },
  };
}

export default defineConfig({
  plugins: [serviceWorker()],
  build: { target: 'es2022', outDir: 'dist', emptyOutDir: true },
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  test: { include: ['tests/unit/**/*.test.js'], environment: 'node' },
});
