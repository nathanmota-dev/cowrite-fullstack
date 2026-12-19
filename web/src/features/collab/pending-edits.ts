/**
 * Whether local edits may not have reached the server yet. An edit made without a connection
 * stays pending until the client answers the server's sync step 1 with a step 2, which carries
 * everything the server is missing.
 */
export class CPendingEdits {
  private VUnsent = false

  /** Records a frame the client tried to send, and whether the socket took it. */
  MRecord(VFrame: Uint8Array, VLocalEdit: boolean, VDelivered: boolean): void {
    if (VLocalEdit) {
      if (!VDelivered) this.VUnsent = true
      return
    }
    const VIsStepTwo = VFrame[0] === 0 && VFrame[1] === 1
    if (VIsStepTwo && VDelivered) this.VUnsent = false
  }

  MHasUnsent(): boolean {
    return this.VUnsent
  }
}

/**
 * Asks the browser to confirm before the page closes while `VHasPending` says that edits would be
 * lost. Returns the function that removes the listener.
 */
export function FWarnBeforeUnload(VHasPending: () => boolean): () => void {
  const FListener = (VEvent: BeforeUnloadEvent) => {
    if (!VHasPending()) return
    VEvent.preventDefault()
    // Older browsers only ask when this is set.
    VEvent.returnValue = ''
  }
  window.addEventListener('beforeunload', FListener)
  return () => window.removeEventListener('beforeunload', FListener)
}
