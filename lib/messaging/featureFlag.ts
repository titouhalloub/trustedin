/** Encrypted messaging stays off unless NEXT_PUBLIC_E2EE_MESSAGING is exactly "on". */
export function isEncryptedMessagingEnabled(): boolean {
  return process.env.NEXT_PUBLIC_E2EE_MESSAGING === 'on';
}
