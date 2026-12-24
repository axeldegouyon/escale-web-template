import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AgentEvent } from '@escale/sdk';
import { conditionOf, simpleOf } from '../admin/src/forms/condition.ts';
import { differences, fromInput, readProposal, toInput } from '../admin/src/forms/values.ts';
import { addEvent, settle, type Entry } from '../shared/src/chat/transcript.ts';
import { parseHash } from '../shared/src/router.ts';

test('an address gives its parts and its query', () => {
  const { path, parts, query } = parseHash('#/tickets/a%20b?tab=trace&x=1');
  assert.equal(path, '/tickets/a b');
  assert.deepEqual(parts, ['tickets', 'a b']);
  assert.equal(query.get('tab'), 'trace');
  assert.deepEqual(parseHash('').parts, []);
  assert.deepEqual(parseHash('#/%E0%A4%A').parts, ['%E0%A4%A']);
});

test('a card takes the place of the call that waits for a decision', () => {
  const events = [
    { type: 'tool_progress', callId: 'a', tool: 'get', title: 'Reading', status: 'done' },
    { type: 'tool_progress', callId: 'b', tool: 'change', title: 'Changing', status: 'started' },
    { type: 'action', action: { id: 'x' } },
  ] as AgentEvent[];
  const entries = events.reduce<readonly Entry[]>(addEvent, []);
  assert.deepEqual(
    entries.map(({ kind, id }) => [kind, id]),
    [
      ['tool', 'a'],
      ['action', 'x'],
    ],
  );
});

test('the chat follows the events, and the final text wins', () => {
  const events = [
    { type: 'tool_progress', callId: 'c', tool: 'find', title: 'Looking', status: 'started' },
    { type: 'text', messageId: 'm', text: 'My card ' },
    { type: 'text', messageId: 'm', text: 'is 4242' },
    { type: 'message', messageId: 'm', text: 'My card is hidden', aiGenerated: true, sources: [] },
  ] as AgentEvent[];
  const entries = events.reduce<readonly Entry[]>(addEvent, []);
  assert.equal(entries.length, 2);
  assert.ok(entries[1]?.kind === 'agent' && entries[1].text === 'My card is hidden');
  assert.ok(entries[1].done);
});

test('an interrupted answer leaves nothing that seems to go on', () => {
  const started: Entry[] = [
    { kind: 'tool', id: 'c', title: 'Looking', status: 'started' },
    { kind: 'agent', id: 'm', text: 'Hel', done: false, sources: [], rating: null },
  ];
  const [tool, agent] = settle(started);
  assert.ok(tool?.kind === 'tool' && tool.status === 'failed');
  assert.ok(agent?.kind === 'agent' && agent.done);
});

test('a form reads back what it shows', () => {
  for (const [kind, value] of [
    ['number', 12],
    ['money', 2_500_000],
    ['lines', ['a', 'b']],
    ['json', { a: [1] }],
    ['text', 'hello'],
    ['checkbox', true],
  ] as const) {
    assert.deepEqual(fromInput(kind, toInput(kind, value)), value, kind);
  }
  assert.equal(fromInput('number', ''), null);
  assert.equal(fromInput('text', '  '), null);
  assert.equal(toInput('secret', 'hidden'), '', 'a secret never shows');
  assert.throws(() => fromInput('json', '{'), SyntaxError);
});

test('two versions differ by value, and a list stays whole', () => {
  const before = { name: 'a', tags: ['x'], rule: { max: 1 }, steps: [{ title: 'one' }] };
  const after = { name: 'a', tags: ['x', 'y'], rule: { max: 2 }, steps: [] };
  assert.deepEqual(differences(before, after), [
    { path: 'tags', before: 'x', after: 'x\ny' },
    { path: 'rule.max', before: '1', after: '2' },
    { path: 'steps[1].title', before: 'one', after: '' },
  ]);
});

test('a drafted link gives values, and anything else gives none', () => {
  const draft = Buffer.from(JSON.stringify({ instanceName: 'Café' })).toString('base64url');
  assert.deepEqual(readProposal(draft), { instanceName: 'Café' });
  for (const text of [null, '', '%%%', Buffer.from('[1]').toString('base64url')]) {
    assert.equal(readProposal(text), null);
  }
});

test('a simple condition can be edited by field, and a composed one cannot', () => {
  const condition = conditionOf({ fact: 'args.amount', op: 'lte', value: '50' });
  assert.deepEqual(condition, { op: 'lte', left: { fact: 'args.amount' }, right: { value: 50 } });
  assert.deepEqual(simpleOf(condition), { fact: 'args.amount', op: 'lte', value: '50' });
  assert.deepEqual(conditionOf({ fact: 'customer.plan', op: 'exists', value: 'x' }), {
    op: 'exists',
    left: { fact: 'customer.plan' },
  });
  assert.equal(simpleOf({ all: [condition] } as never), null);
});
