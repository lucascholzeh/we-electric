import { z } from 'zod';

const text = z.string().min(1).max(2000).refine((value) => value.trim().length > 0
  && [...value].every((character) => character.codePointAt(0) >= 32));
const key = text.max(200);
const uuid = z.uuid();
export const goldSchemas = Object.freeze({
  build: z.strictObject({ key, description: text }),
  validate: z.strictObject({ revisionId: uuid, reason: text }),
  activate: z.strictObject({ key, revisionId: uuid, expectedPublicationId: uuid.nullable(), reason: text }),
  rollback: z.strictObject({ key, revisionId: uuid, expectedPublicationId: uuid, reason: text }),
  show: z.strictObject({ revisionId: uuid.nullable().default(null) }),
});

export function goldError(code) { return Object.assign(new Error(code), { code }); }

export function validateGoldInput(operation, input) {
  const parsed = goldSchemas[operation]?.safeParse(input);
  if (!parsed?.success) throw goldError('GOLD_INVALID_INPUT');
  return parsed.data;
}

export function parseGoldCommand(argv) {
  if (!Array.isArray(argv)) throw goldError('GOLD_INVALID_INPUT');
  const [command, ...args] = argv;
  if (typeof command !== 'string' || !command.startsWith('gold-')) throw goldError('GOLD_INVALID_INPUT');
  const operation = command.slice(5);
  let input;
  if (operation === 'build' && args.length === 2) input = { key: args[0], description: args[1] };
  if (operation === 'validate' && args.length === 2) input = { revisionId: args[0], reason: args[1] };
  if (['activate', 'rollback'].includes(operation) && args.length === 4) input = {
    key: args[0], revisionId: args[1], expectedPublicationId: args[2] === 'none' ? null : args[2], reason: args[3],
  };
  if (operation === 'show' && args.length <= 1) input = { revisionId: args[0] ?? null };
  return { command, operation, ...validateGoldInput(operation, input) };
}

export function createGoldRuntime(repository) {
  return Object.fromEntries(Object.keys(goldSchemas).map((operation) => [operation,
    (input) => repository[operation](validateGoldInput(operation, input))]));
}
