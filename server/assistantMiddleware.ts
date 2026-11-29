import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { TLSSocket } from 'node:tls';
import { MAX_AGENT_FACT, MAX_AGENT_QUESTION, SPECIALIST_IDS, type AgentQuestion } from '../src/lib/assistant/agentContracts.ts';
import { AgentOutOfScopeError, runAgentTeam } from './agentTeam.ts';

const endpoint = '/api/assistant/agents';
const maxBodyBytes = 16 * 1024;
const maxConcurrent = 2;
const maxPerMinute = 6;

interface Settings {
  apiKey?: string;
  model: string;
  lanCode?: string;
}

function json(res: ServerResponse, status: number, body: object) {
  if (res.destroyed || res.writableEnded) return;
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(body));
}

function requestOrigin(req: IncomingMessage) {
  const host = req.headers[':authority'] ?? req.headers.host;
  if (typeof host !== 'string' || !host) return null;
  try {
    const scheme = (req.socket as TLSSocket).encrypted ? 'https' : 'http';
    const origin = new URL(`${scheme}://${host}`);
    return origin.pathname === '/' && !origin.search && !origin.hash && !origin.username && !origin.password ? origin : null;
  } catch {
    return null;
  }
}

function isLocal(req: IncomingMessage, origin: URL | null) {
  const remote = req.socket.remoteAddress;
  const localSocket = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
  return localSocket && Boolean(origin && ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
}

function hasCode(given: string | string[] | undefined, expected: string | undefined) {
  if (typeof given !== 'string' || !expected) return false;
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

class BodyTooLargeError extends Error {}

async function readQuestion(req: IncomingMessage): Promise<AgentQuestion | null> {
  if (Number(req.headers['content-length']) > maxBodyBytes) throw new BodyTooLargeError();
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > maxBodyBytes) throw new BodyTooLargeError();
    chunks.push(bytes);
  }

  const data: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (typeof data !== 'object' || data === null || !('question' in data) || !('facts' in data)) return null;
  const question = typeof data.question === 'string' ? data.question.trim() : '';
  if (!question || question.length > MAX_AGENT_QUESTION || typeof data.facts !== 'object' || data.facts === null) return null;
  const facts = data.facts as Record<string, unknown>;
  const validated: AgentQuestion['facts'] = { cost: '', reactive: '', reading: '', quality: '' };
  for (const id of SPECIALIST_IDS) {
    const fact = facts[id];
    if (typeof fact !== 'string' || fact.length > MAX_AGENT_FACT) return null;
    validated[id] = fact;
  }
  return { question, facts: validated };
}

export function createAssistantMiddleware(settings: Settings, runTeam = runAgentTeam) {
  let active = 0;
  let admitted: number[] = [];
  const lanCode = settings.lanCode && /^[!-~]{16,128}$/.test(settings.lanCode) ? settings.lanCode : undefined;

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url?.split('?', 1)[0] !== endpoint) return next();
    const origin = requestOrigin(req);
    const local = isLocal(req, origin);
    const available = Boolean(settings.apiKey && (local || (origin?.protocol === 'https:' && lanCode)));

    if (req.method === 'GET') {
      return json(res, 200, { available, requiresAccessCode: available && !local });
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return json(res, 405, { error: 'method' });
    }
    if (!origin || req.headers.origin !== origin.origin) return json(res, 403, { error: 'origin' });
    const apiKey = settings.apiKey;
    if (!available || !apiKey) return json(res, 503, { error: 'unavailable' });
    if (!local && !hasCode(req.headers['x-volt-assistant-code'], lanCode)) {
      return json(res, 401, { error: 'access_code' });
    }
    if (req.headers['content-type']?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
      return json(res, 415, { error: 'content_type' });
    }

    const now = Date.now();
    admitted = admitted.filter(time => time > now - 60_000);
    if (active >= maxConcurrent || admitted.length >= maxPerMinute) return json(res, 429, { error: 'busy' });
    // Acquire a slot before reading the payload to bound work from parallel requests.
    active++;
    const disconnect = new AbortController();
    const cancel = () => disconnect.abort();
    const bodyTimeout = setTimeout(() => req.destroy(), 5_000);
    res.once('close', cancel);
    try {
      let input: AgentQuestion | null;
      try {
        input = await readQuestion(req);
      } catch (error) {
        req.resume();
        return json(res, error instanceof BodyTooLargeError ? 413 : 400, { error: 'input' });
      } finally {
        clearTimeout(bodyTimeout);
      }
      if (!input) return json(res, 400, { error: 'input' });
      if (disconnect.signal.aborted) return;
      // A second request may have filled the window while this body was arriving.
      if (admitted.length >= maxPerMinute) return json(res, 429, { error: 'busy' });
      admitted.push(Date.now());
      const signal = AbortSignal.any([disconnect.signal, AbortSignal.timeout(20_000)]);
      const result = await runTeam(input, { apiKey, model: settings.model, signal });
      return json(res, 200, result);
    } catch (error) {
      if (error instanceof AgentOutOfScopeError) return json(res, 422, { error: 'out_of_scope' });
      return json(res, 503, { error: 'unavailable' });
    } finally {
      res.off('close', cancel);
      clearTimeout(bodyTimeout);
      active--;
    }
  };
}
