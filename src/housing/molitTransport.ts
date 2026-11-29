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

const retryable = /^MOLIT_HTTP_(?:TIMEOUT|CONNECTION|DNS|408|502|503|504)$/;
const alternateProbeEligible = /^MOLIT_(?:HTTP_(?:TRANSPORT|TIMEOUT|CONNECTION|DNS|408|502|503|504)|RESPONSE_0?4)$/;

export const molitErrorCode = (error: unknown) =>
  error instanceof Error && /^MOLIT_[A-Z0-9_]+$/.test(error.message) ? error.message : 'APT_REFRESH_FAILED';

export async function retryTransientMolit<T>(
  operation: () => Promise<T>,
  pause: () => Promise<unknown> = () => new Promise(resolve => setTimeout(resolve, 750)),
): Promise<T> {
  try { return await operation(); }
  catch (error) {
    if (!retryable.test(molitErrorCode(error))) throw error;
    await pause();
    return operation();
  }
}

type Probe<T> = { district: string; status: 'available'; rows: T } | { district: string; status: 'failed'; code: string };

/** If both independent probes fail, keep the scheduled run bounded and do not start batch writes. */
export async function confirmMolitReachability<T>(
  first: string, alternate: string | undefined, load: (district: string) => Promise<T>,
): Promise<Probe<T>[]> {
  try { return [{ district: first, status: 'available', rows: await load(first) }]; }
  catch (error) {
    const code = molitErrorCode(error);
    if (!alternate || alternate === first || !alternateProbeEligible.test(code)) throw error;
    return [
      { district: first, status: 'failed', code },
      { district: alternate, status: 'available', rows: await load(alternate) },
    ];
  }
}
