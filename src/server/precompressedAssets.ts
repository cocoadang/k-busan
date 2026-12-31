import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { RequestHandler } from 'express';

export function precompressedAssets(dist: string): RequestHandler {
  const root = join(dist, '.apt/encoded');
  const available = new Set(readdirSync(root));
  return (req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.headers.range) return next();
    const name = req.path.slice(1);
    if (!available.has(name + '.br')) return next();
    res.vary('Accept-Encoding');
    const encoding = req.acceptsEncodings('br', 'gzip', 'identity');
    if (encoding !== 'br' && encoding !== 'gzip') return next();
    const file = name + '.' + encoding;
    if (!available.has(file)) return next();
    res.type(name.endsWith('.css') ? 'text/css' : 'application/javascript');
    res.set('Content-Encoding', encoding);
    res.sendFile(join(root, file), {maxAge:'1y', immutable:true, acceptRanges:false});
  };
}
