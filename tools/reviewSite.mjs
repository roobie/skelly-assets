// The showcase served to headless Chromium for the review tools (model-sheet.mjs, driver-view.mjs, pose-sheet.mjs):
// the site built without the tree's files (site/build.mjs --no-tree) over the tree itself, and a browser that draws
// WebGL on SwiftShader since headless Chromium has no GPU.
/** @import { ServerResponse } from 'node:http' */
/** @import { AddressInfo } from 'node:net' */
/** @import { Browser, Page, ViewportSize } from 'playwright' */
import { execFileSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import process from 'node:process';
import { isFile } from './isFile.mjs';

const repo = resolve(import.meta.dirname, '..');
/** @type {Readonly<Record<string, string>>} */
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.glb': 'model/gltf-binary',
};

/**
 * Builds the showcase from the tree at `built` into `site`, leaving the tree's unchanged files to the server.
 * @param {string} built
 * @param {string} site
 */
export function buildSite(built, site) {
  execFileSync(process.execPath, [join(repo, 'site/build.mjs'), '--built', built, '--no-tree', site], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

/**
 * The file a request for `pathname` reads from `site` (built by buildSite) over the tree at `built`, or undefined when
 * it names none: a path under built/ the site does not hold is read from the tree. Both roots are made absolute first,
 * since a requested path resolves to an absolute one that must lie under its root.
 * @param {string} siteRoot
 * @param {string} builtRoot
 * @returns {(pathname: string) => string | undefined}
 */
export function siteFiles(siteRoot, builtRoot) {
  const site = resolve(siteRoot);
  const built = resolve(builtRoot);
  /** @param {string} pathname */
  const sitePath = (pathname) => {
    const path = resolve(site, `.${pathname}`);
    if (!path.startsWith(site + sep)) return undefined;
    if (isFile(path) || !pathname.startsWith('/built/')) return path;
    const fromTree = resolve(built, `.${pathname.slice('/built'.length)}`);
    return fromTree.startsWith(built + sep) ? fromTree : undefined;
  };
  return (pathname) => {
    const path = sitePath(pathname);
    return path && isFile(path) ? path : undefined;
  };
}

/**
 * Answers a request with the file at `path`, or a 404 when there is none.
 * @param {ServerResponse} response
 * @param {string | undefined} path
 */
export function sendFile(response, path) {
  if (!path) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
  createReadStream(path).pipe(response);
}

/**
 * Serves `site` on a free local port, as siteFiles reads it.
 * @param {string} siteRoot
 * @param {string} builtRoot
 */
export async function serveSite(siteRoot, builtRoot) {
  const fileOf = siteFiles(siteRoot, builtRoot);
  const server = createServer((request, response) => {
    if (request.url === undefined) {
      response.writeHead(400).end();
      return;
    }
    sendFile(response, fileOf(decodeURIComponent(new URL(request.url, 'http://site').pathname)));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', () => done(undefined)));
  return { origin: originOf(server), close: () => server.close() };
}

/**
 * Where a listening server answers on this machine. A vite dev server's `httpServer` is one, though this package does
 * not depend on vite to say so.
 * @param {{ address(): AddressInfo | string | null } | null} server
 */
export function originOf(server) {
  const address = server?.address();
  if (address === null || address === undefined || typeof address === 'string') {
    throw new Error('the server listens on no port');
  }
  return `http://127.0.0.1:${address.port}`;
}

/**
 * Headless Chromium with WebGL on the software rasteriser.
 * @returns {Promise<Browser>}
 */
export async function launchBrowser() {
  const { chromium } = await import('playwright');
  return chromium.launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
}

/**
 * A page of the served site, open once the function it exposes as `api` on `window` is up, or the page's errors.
 * @param {Browser} browser
 * @param {string} origin
 * @param {string} file
 * @param {string} api
 * @param {{ viewport?: ViewportSize | undefined }} [options]
 * @returns {Promise<{ page: Page; errors: string[] }>}
 */
export async function openPage(browser, origin, file, api, { viewport } = {}) {
  const page = await browser.newPage(viewport ? { viewport } : {});
  /** @type {string[]} */
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}/${file}`);
  await waitForApi(page, api).catch(() => {
    throw new Error(`${file} did not start: ${errors.join('; ') || 'no error reported'}`);
  });
  return { page, errors };
}

/**
 * Waits until `page` puts the function `api` on `window`, which a page of the site does once it has started.
 * @param {Page} page
 * @param {string} api
 * @param {number} [timeout]
 */
export const waitForApi = (page, api, timeout = 30_000) =>
  page.waitForFunction((name) => typeof Object.getOwnPropertyDescriptor(window, name)?.value === 'function', api, {
    timeout,
  });

/**
 * The first line of what a driven page threw, for the one line a sheet reports it on: playwright's messages go on into
 * its call log.
 * @param {unknown} error
 */
export const firstLineOf = (error) => (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '';
