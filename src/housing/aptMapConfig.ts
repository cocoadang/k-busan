import type { RequestHandler } from 'express';

export const aptMapConfigHandler: RequestHandler = (_req, res) => {
  // Only expose the public SDK key restricted to the registered web origin.
  // Never fall back to a server-side key.
  res.set('Cache-Control', 'no-store');
  res.json({ kakaoJavaScriptKey: process.env.APT_KAKAO_JAVASCRIPT_KEY?.trim() || null });
};
