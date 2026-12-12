/**
 * Tells that the permissions of a document changed: member invited, changed or removed, link
 * revoked, document deleted. Every such change must call it, after the database write.
 *
 * Does nothing yet: the collaboration phase publishes `perm:<docId>` on Redis here, so every
 * instance drops or downgrades the open connections of that document.
 */
export async function FNotifyPermissionChanged(_VDocumentId: string): Promise<void> {}
