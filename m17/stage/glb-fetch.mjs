const GH_PAGES_HOST = 'zxc653938170-bit.github.io';
const FASTLY_MIRROR_BASE = 'https://fastly.jsdelivr.net/gh/zxc653938170-bit/zxc653938170-bit.github.io@main/';

function buildCandidates(targetUrl) {
  const primary = targetUrl instanceof URL ? targetUrl.href : String(targetUrl);
  const out = [{ url: primary, timeoutMs: 15000, label: 'origin' }];
  if (typeof location !== 'undefined' && location.hostname === GH_PAGES_HOST) {
    try {
      const relPath = new URL(primary, location.href).pathname.replace(/^\/+/, '');
      if (relPath && relPath.endsWith('.glb')) {
        out.push({ url: FASTLY_MIRROR_BASE + relPath, timeoutMs: 18000, label: 'fastly-mirror' });
      }
    } catch {
      // Ignore malformed URL fallback
    }
  }
  out.push({ url: primary, timeoutMs: 20000, label: 'origin-retry' });
  return out;
}

export async function fetchGlbWithFallback(targetUrl, { signal = null, isMobile = false } = {}) {
  const candidates = buildCandidates(targetUrl);
  let lastErr = null;
  for (let i = 0; i < candidates.length; i++) {
    if (signal?.aborted) throw signal.reason;
    const { url, timeoutMs, label } = candidates[i];
    const ac = new AbortController();
    const stop = () => ac.abort();
    const timer = setTimeout(stop, isMobile ? timeoutMs : Math.min(timeoutMs, 18000));
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const res = await fetch(url, { signal: ac.signal, cache: 'default' });
      if (!res.ok) throw Error('HTTP ' + res.status);
      const expectedLen = Number(res.headers.get('content-length') || 0);
      const bytes = await res.arrayBuffer();
      if (bytes.byteLength < 20) throw Error('GLB 文件不完整');
      if (expectedLen > 0 && bytes.byteLength < expectedLen) throw Error('GLB 下载被截断');
      const dv = new DataView(bytes);
      if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2) {
        throw Error('无效 glTF 2.0');
      }
      const declaredLen = dv.getUint32(8, true);
      if (declaredLen > 0 && bytes.byteLength < declaredLen) {
        throw Error('GLB 数据截断');
      }
      return bytes;
    } catch (err) {
      if (signal?.aborted) throw signal.reason;
      lastErr = err;
      console.warn(`GLB load failed (${label}):`, url, err?.message || err);
      if (i < candidates.length - 1) {
        await new Promise(r => setTimeout(r, 450 * (i + 1)));
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
    }
  }
  throw lastErr || Error('GLB 下载失败');
}
