import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function readBuildMetadata() {
  let appVersion = '2.3.2';
  let appVersionCode = 6;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));
    if (typeof pkg.version === 'string' && pkg.version.trim()) {
      appVersion = pkg.version.trim();
    }
  } catch {
    // keep default
  }

  try {
    const gradle = fs.readFileSync(path.resolve(__dirname, 'android/app/build.gradle'), 'utf8');
    const match = gradle.match(/versionCode\s+(\d+)/);
    if (match) {
      appVersionCode = Number(match[1]);
    }
  } catch {
    // keep default
  }

  let commitSha =
    (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '').trim().slice(0, 7);
  if (!commitSha) {
    try {
      commitSha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim()
        .slice(0, 7);
    } catch {
      commitSha = 'dev';
    }
  }

  return { appVersion, appVersionCode, commitSha };
}

const buildMetadata = readBuildMetadata();

function collectFilesRecursively(baseDir: string, currentDir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const abs = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '.well-known') continue;
      results.push(...collectFilesRecursively(baseDir, abs));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, abs).split(path.sep).join('/');
      if (rel === 'ota-manifest.json') continue;
      results.push(rel);
    }
  }
  return results;
}

function versionManifestPlugin(): Plugin {
  return {
    name: 'omnidoc-version-manifest',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source:
          JSON.stringify(
            {
              appId: 'studio.omnidoc.mobile',
              version: buildMetadata.appVersion,
              versionCode: buildMetadata.appVersionCode,
              commitSha: buildMetadata.commitSha,
              builtAt: new Date().toISOString(),
            },
            null,
            2
          ) + '\n',
      });
    },
    writeBundle(options) {
      const outDir = options.dir ? path.resolve(options.dir) : path.resolve(__dirname, 'dist');
      if (!fs.existsSync(outDir)) return;
      const files = collectFilesRecursively(outDir, outDir)
        .sort()
        .map((relPath) => {
          const buf = fs.readFileSync(path.join(outDir, relPath));
          return {
            path: relPath,
            sha256: createHash('sha256').update(buf).digest('hex').toLowerCase(),
            sizeBytes: buf.byteLength,
          };
        });
      const otaManifest = {
        appId: 'studio.omnidoc.mobile',
        version: buildMetadata.appVersion,
        versionCode: buildMetadata.appVersionCode,
        commitSha: buildMetadata.commitSha,
        builtAt: new Date().toISOString(),
        files,
      };
      fs.writeFileSync(
        path.join(outDir, 'ota-manifest.json'),
        JSON.stringify(otaManifest, null, 2) + '\n'
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), versionManifestPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(buildMetadata.appVersion),
    __APP_VERSION_CODE__: JSON.stringify(buildMetadata.appVersionCode),
    __APP_COMMIT_SHA__: JSON.stringify(buildMetadata.commitSha),
  },
  server: {
    port: 5174,
    host: true,
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules')) {
            if (id.includes('pdf-lib') || id.includes('pdfjs-dist')) {
              return 'vendor-pdf';
            }
            if (id.includes('docx') || id.includes('pptxgenjs') || id.includes('xlsx') || id.includes('jszip')) {
              return 'vendor-office';
            }
            if (id.includes('react') || id.includes('react-dom')) {
              return 'vendor-react';
            }
            return 'vendor-utils';
          }
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
  },
});
