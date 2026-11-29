import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { test } from 'node:test';
import { createAssistantMiddleware } from '../server/assistantMiddleware';
import { AgentOutOfScopeError, runAgentTeam } from '../server/agentTeam';
import type { AgentQuestion } from '../src/lib/assistant/agentContracts';
import { prepareAgentQuestion } from '../src/lib/assistant/agentContext';
import { SAMPLE_FACILITIES, SAMPLE_INVOICES, SAMPLE_TASKS } from '../src/utils/sampleData';

const input: AgentQuestion = {
  question: 'Maliyeti ve reaktif enerji etkisini birlikte değerlendir.',
  facts: { reading: 'READING_MARKER', cost: 'COST_MARKER', reactive: 'REACTIVE_MARKER', quality: 'QUALITY_MARKER' },
};

function providerReply(text: string) {
  return Response.json({ status: 'completed', output: [{ type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text }] }] });
}

test('manager launches both relevant specialists in parallel and scopes their context', async () => {
  const calls: string[] = [];
  let releaseFirst!: () => void;
  const firstSpecialist = new Promise<void>(resolve => { releaseFirst = resolve; });
  const fetcher: typeof fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    assert.equal(body.store, false);
    assert.equal(body.model, 'test-model');
    calls.push(JSON.stringify(body));
    const call = calls.length;
    if (call === 1) {
      assert.ok(!calls[0].includes('_MARKER'));
      return providerReply(JSON.stringify({ specialists: ['cost', 'reactive'] }));
    }
    if (call === 2) {
      await firstSpecialist;
      return providerReply('Maliyet özeti.');
    }
    if (call === 3) {
      releaseFirst();
      return providerReply('Reaktif enerji özeti.');
    }
    return providerReply('Maliyet ve reaktif enerji yanıtı.');
  };
  const result = await runAgentTeam(input, { apiKey: 'synthetic', model: 'test-model', signal: AbortSignal.timeout(1000), fetcher });
  assert.deepEqual(result, { text: 'Maliyet ve reaktif enerji yanıtı.', specialists: ['cost', 'reactive'] });
  assert.match(calls[1], /COST_MARKER/);
  assert.doesNotMatch(calls[1], /READING_MARKER|REACTIVE_MARKER|QUALITY_MARKER/);
  assert.match(calls[2], /REACTIVE_MARKER/);
  assert.doesNotMatch(calls[2], /READING_MARKER|COST_MARKER|QUALITY_MARKER/);
  assert.match(calls[3], /Maliyet özeti/);
  assert.match(calls[3], /Reaktif enerji özeti/);
});

test('an out-of-scope question cannot call a specialist', async () => {
  let calls = 0;
  const fetcher: typeof fetch = async () => {
    calls++;
    return providerReply('{"specialists":[]}');
  };
  await assert.rejects(runAgentTeam(input, { apiKey: 'synthetic', model: 'test-model', signal: new AbortController().signal, fetcher }), AgentOutOfScopeError);
  assert.equal(calls, 1);
});

test('HTTP endpoint validates origin, bounds the payload, requires the LAN code and limits calls', async () => {
  let calls = 0;
  const code = 'synthetic-code-value';
  const handler = createAssistantMiddleware({ apiKey: 'synthetic', model: 'test-model', lanCode: code }, async () => {
    calls++;
    return { text: 'Yanıt', specialists: ['cost'] };
  });
  const server = createServer((req, res) => {
    // Exercise the HTTPS authorization branch with synthetic socket metadata.
    if (req.headers['x-test-https'] === '1') {
      Object.assign(req.socket, { encrypted: true });
      req.headers[':authority'] = req.headers.host;
      delete req.headers.host;
    }
    void handler(req, res, () => res.writeHead(404).end());
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected a loopback port');
  const port = address.port;
  const localHost = '127.0.0.1:' + port;
  const lanHost = 'volt-lite.test:' + port;
  const call = (method: string, host: string, origin?: string, body?: string, accessCode?: string) => new Promise<{status: number; data: string;}>((resolve, reject) => {
    const req = request({
      hostname: '127.0.0.1', port, path: '/api/assistant/agents', method, agent: false,
      headers: {
        Host: host,
        ...(origin && { Origin: origin }),
        ...(origin?.startsWith('https:') && { 'X-Test-Https': '1' }),
        ...(body && { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }),
        ...(accessCode && { 'X-Volt-Assistant-Code': accessCode }),
      },
    }, res => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => resolve({ status: res.statusCode ?? 0, data }));
    });
    req.on('error', reject);
    req.end(body);
  });
  try {
    const body = JSON.stringify(input);
    const localOrigin = 'http://' + localHost;
    const lanOrigin = 'https://' + lanHost;
    const insecureState = await call('GET', lanHost);
    assert.deepEqual(JSON.parse(insecureState.data), { available: false, requiresAccessCode: false });
    assert.equal((await call('POST', lanHost, 'http://' + lanHost, body, code)).status, 503);
    const state = await call('GET', lanHost, lanOrigin);
    assert.deepEqual(JSON.parse(state.data), { available: true, requiresAccessCode: true });
    assert.equal((await call('POST', localHost, 'http://other.test', body)).status, 403);
    assert.equal((await call('POST', lanHost, lanOrigin, body)).status, 401);
    assert.equal((await call('POST', localHost, localOrigin, 'x'.repeat(17 * 1024))).status, 413);
    assert.equal((await call('POST', localHost, localOrigin, '{}')).status, 400);
    assert.equal(calls, 0);
    assert.equal((await call('POST', lanHost, lanOrigin, body, code)).status, 200);
    for (let i = 0; i < 5; i++) assert.equal((await call('POST', localHost, localOrigin, body)).status, 200);
    assert.equal((await call('POST', localHost, localOrigin, body)).status, 429);
    assert.equal(calls, 6);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

test('facts stay inside the selected facility and period using only computed values', () => {
  const active = SAMPLE_FACILITIES[0];
  const selected = SAMPLE_INVOICES.find(invoice => invoice.facilityId === active.id && invoice.period === 'Ağustos 2026');
  assert.ok(selected);
  const otherFacility = { id: 'other-facility-identifier', name: 'Other Plant Sentinel' };
  const invoices = [
    ...SAMPLE_INVOICES,
    { ...selected, id: 'other-invoice-identifier', facilityId: otherFacility.id, totalAmount: 987654.32, totalKwh: 876543.21 },
  ];
  const tasks = [
    ...SAMPLE_TASKS,
    { id: 'task-identifier', title: 'PRIVATE_TASK', owner: 'PRIVATE_OWNER', status: 'todo' as const, facilityId: active.id, dueDate: '2026-12-04' },
  ];
  const context = { facilityId: active.id, facilities: [active, otherFacility], invoices, selectedInvoice: selected, tasks };
  const prepared = prepareAgentQuestion('Maliyet ve reaktif enerji farklarını açıkla.', context);
  assert.ok(prepared);
  assert.equal(prepared.period, 'Ağustos 2026');
  assert.match(prepared.request.facts.cost, /104\.500/);
  assert.match(prepared.request.facts.reactive, /29\.800/);
  assert.doesNotMatch(prepared.request.facts.reading, /Eylül 2026|Ekim 2026/);
  assert.doesNotMatch(JSON.stringify(prepared.request), /Other Plant|other-invoice|other-facility|987\.654|876\.543|PRIVATE_TASK|PRIVATE_OWNER|Bursa/);
  assert.equal(prepareAgentQuestion('Hangi tesis daha pahalı?', context), null);
  assert.equal(prepareAgentQuestion('Hangi tesisin enerji maliyeti daha yüksek?', context), null);
  assert.equal(prepareAgentQuestion('Tesislerin maliyetlerini kıyasla.', context), null);
  assert.equal(prepareAgentQuestion('Other Plant Sentinel tesisinin maliyeti nedir?', context), null);
  assert.equal(prepareAgentQuestion('Maliyet nedir?', { ...context, selectedInvoice: invoices.at(-1) }), null);
});
