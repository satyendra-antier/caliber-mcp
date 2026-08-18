'use strict';

const http = require('node:http');
const { searchProducts } = require('./search');

function defaultComplete() {
  return Promise.reject(new Error('ANTHROPIC_API_KEY not configured — using keyword fallback'));
}

function createServer({ complete = defaultComplete, logger = console } = {}) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (req.method !== 'GET' || url.pathname !== '/products/search') {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'not_found' }));
        return;
      }
      const q = url.searchParams.get('q') || '';
      const out = await searchProducts(q, { complete, logger });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(out));
    } catch (err) {
      logger.error?.('unhandled', err);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ products: [], meta: { source: 'safe_empty', error: 'internal' } }));
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, () => console.log(`listening ${port}`));
}

module.exports = { createServer };
