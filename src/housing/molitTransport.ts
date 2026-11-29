const dns = new Set(['ENOTFOUND', 'EAI_AGAIN']);
const timeouts = new Set(['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT']);
const connections = new Set(['ECONNRESET', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE', 'UND_ERR_SOCKET']);
const tls = new Set([
  'CERT_HAS_EXPIRED', 'CERT_NOT_YET_VALID', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'ERR_TLS_CERT_ALTNAME_INVALID',
  'SELF_SIGNED_CERT_IN_CHAIN', 'UNABLE_TO_GET_ISSUER_CERT', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
]);

export function classifyMolitTransport(error: unknown) {
  if (!(error instanceof Error)) return 'MOLIT_HTTP_TRANSPORT';
  const cause = error.cause;
  const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined;
  if (error.name === 'TimeoutError' || (typeof code === 'string' && timeouts.has(code))) return 'MOLIT_HTTP_TIMEOUT';
  if (typeof code === 'string' && dns.has(code)) return 'MOLIT_HTTP_DNS';
  if (typeof code === 'string' && tls.has(code)) return 'MOLIT_HTTP_TLS';
  if (typeof code === 'string' && connections.has(code)) return 'MOLIT_HTTP_CONNECTION';
  return 'MOLIT_HTTP_TRANSPORT';
}
