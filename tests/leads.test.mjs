import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createLeadHandler } from '../server/leads.mjs';

test('lead endpoint validates input, restricts abuse and reports real delivery failures', async t => {
  const sent = [];
  const handler = createLeadHandler({ origin: 'https://tyumen-factory.ru', send: async lead => {
    if (lead.fields.name === 'Failure') throw new Error('private SMTP error');
    sent.push(lead);
  } });
  const server = http.createServer(async (req, res) => {
    try { res.end(JSON.stringify(await handler(req, res))); }
    catch (error) { res.statusCode = error.status || 500; res.end(JSON.stringify({ error: error.message })); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => { server.closeIdleConnections(); server.close(resolve); }));
  const url = `http://127.0.0.1:${server.address().port}/api/leads`;
  const input = { kind: 'lead', fields: { name: 'Test', contact: '@test', message: 'Test project' }, consent: true, page: '/' };
  const post = (value, origin = 'https://tyumen-factory.ru') => fetch(url, { method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
  assert.equal((await post(input, 'https://other.example')).status, 403);
  assert.equal((await fetch(url)).status, 405);
  assert.equal((await post({ ...input, consent: false })).status, 400);
  assert.equal((await post({ ...input, website: 'spam' })).status, 400);
  assert.equal(sent.length, 0);
  assert.equal((await post(input)).status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].fields.contact, '@test');
  const failed = await post({ ...input, fields: { ...input.fields, name: 'Failure' } });
  assert.equal(failed.status, 502);
  assert.doesNotMatch(await failed.text(), /private SMTP/);
  assert.equal((await post({ kind: 'quiz', consent: true, fields: { name: 'Quiz', company: 'Test', city: 'Omsk', phone: '+70000000000', email: 'test@example.com', audience: ['Clients'], quantity: '10' } })).status, 200);
  assert.equal(sent[1].fields.audience, 'Clients');
  assert.equal((await post(input)).status, 429);
  assert.equal(sent.length, 2);
});
