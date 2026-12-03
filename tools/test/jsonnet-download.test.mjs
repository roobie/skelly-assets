// @ts-check
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';

import { downloadWithRetry } from '../jsonnet/setup.mjs';

// Serves `statuses` in order (the last repeats); reports how many requests arrived.
/** @param {readonly number[]} statuses */
async function stubServer(statuses) {
  const last = statuses.at(-1);
  assert.ok(last !== undefined, 'a stub server serves at least one status');
  let requests = 0;
  const server = createServer((_request, response) => {
    const status = statuses[requests] ?? last;
    requests += 1;
    response.writeHead(status);
    response.end(status === 200 ? 'archive-bytes' : 'upstream trouble');
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address === 'object', 'the stub server listens on a port');
  return {
    url: `http://127.0.0.1:${address.port}/go-jsonnet.tar.gz`,
    requests: () => requests,
    close: () => new Promise((done) => server.close(done)),
  };
}

function recordingSleep() {
  /** @type {number[]} */
  const waits = [];
  return {
    waits,
    /** @param {number} milliseconds */
    sleep: async (milliseconds) => {
      waits.push(milliseconds);
    },
  };
}

test('download succeeds after transient 5xx responses', async () => {
  const stub = await stubServer([504, 503, 200]);
  const { waits, sleep } = recordingSleep();
  try {
    const body = await downloadWithRetry(stub.url, { attempts: 4, delaysMs: [1, 2, 3], sleep });
    assert.equal(body.toString(), 'archive-bytes');
    assert.equal(stub.requests(), 3);
    assert.deepEqual(waits, [1, 2]);
  } finally {
    await stub.close();
  }
});

test('persistent 5xx fails with the URL and last status after the configured attempts', async () => {
  const stub = await stubServer([504]);
  const { waits, sleep } = recordingSleep();
  try {
    await assert.rejects(
      downloadWithRetry(stub.url, { attempts: 3, delaysMs: [1, 2], sleep }),
      (error) => error instanceof Error && error.message.includes(stub.url) && error.message.includes('504'),
    );
    assert.equal(stub.requests(), 3);
    assert.equal(waits.length, 2);
  } finally {
    await stub.close();
  }
});

test('a 4xx response fails at once without retrying', async () => {
  const stub = await stubServer([404]);
  const { waits, sleep } = recordingSleep();
  try {
    await assert.rejects(downloadWithRetry(stub.url, { attempts: 3, delaysMs: [1, 2], sleep }), /404/);
    assert.equal(stub.requests(), 1);
    assert.equal(waits.length, 0);
  } finally {
    await stub.close();
  }
});

test('network errors are retried, then reported with the URL', async () => {
  const { sleep, waits } = recordingSleep();
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    throw new TypeError('fetch failed');
  };
  await assert.rejects(
    downloadWithRetry('http://example.invalid/x', { attempts: 3, delaysMs: [1], fetchImpl, sleep }),
    (error) =>
      error instanceof Error &&
      error.message.includes('http://example.invalid/x') &&
      error.message.includes('fetch failed'),
  );
  assert.equal(calls, 3);
  assert.deepEqual(waits, [1, 1]);
});
