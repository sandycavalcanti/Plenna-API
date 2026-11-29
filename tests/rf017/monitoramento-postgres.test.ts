import assert from 'node:assert/strict';
import test from 'node:test';
import type { Prisma } from '@prisma/client';
import { transaction } from '../../src/modules/monitoramento/postgres.js';

test('RF017 binds installation and access timestamps with an explicit UTC offset', async () => {
  const writes: { strings: readonly string[]; values: readonly unknown[] }[] = [];
  const db: Parameters<typeof transaction>[0] = {
    $queryRaw: async <T>() => [] as T,
    $executeRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
      writes.push('sql' in query ? query : { strings: query, values });
      return 1;
    },
  };
  const tx = transaction(db);
  const start = '2026-11-28T21:20:00.000Z';
  const end = '2026-11-28T21:21:00.000Z';
  await tx.saveInstallation({
    id: 'installation', hash: Buffer.alloc(32), account: 1, context: 'context',
    session: null, start, timezone: 'America/Sao_Paulo', collection: null, until: end,
  });
  await tx.putAccesses('1', [{ key: 'access', start, end: null, quality: 0 }]);
  for (const [query, instants] of [[writes[0]!, [start, end]], [writes[1]!, [start, null]]] as const) {
    const timedValues = query.values.filter((_, index) => query.strings[index + 1]?.startsWith('::timestamptz'));
    assert.deepEqual(timedValues, instants);
  }
});
