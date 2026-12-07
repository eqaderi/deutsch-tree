/**
 * Whether a value is a record: an object that is no list. What was kept on
 * the device (a round, the items of a conversation) comes out of storage as
 * anything at all, and is read back field by field from here.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
