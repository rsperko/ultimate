import type { ConversationId, EntryRecord, Tx } from '@earendil-works/pi-durable'
import type { LinkedImage } from '../shared/protocol.ts'

export const isInput = (entry: EntryRecord) => entry.kind === 'pi.user' || entry.input === true

export function imagesOf(entry: EntryRecord | undefined) {
  return (entry?.model ?? []).flatMap((message) =>
    (message.role === 'user' || message.role === 'toolResult') &&
    typeof message.content !== 'string'
      ? message.content.flatMap((block) => (block.type === 'image' ? [block] : []))
      : [],
  )
}

export type ShownImage = { data: string; mimeType: string } | LinkedImage

export const imageSource = (image: ShownImage) =>
  'url' in image ? image.url : `data:${image.mimeType};base64,${image.data}`

export async function latestImagesEntry(tx: Tx, conversationId: ConversationId) {
  const noImagesInCurrentTurn = new Error(
    'images: "latest" found no images in this turn (your current input and the tool results since); pass an entry id to forward an older one',
  )
  let cursor: Parameters<Tx['scanEntries']>[2]
  do {
    const page = await tx.scanEntries({ conversationId }, 200, cursor)
    for (const entry of page.items) {
      if (imagesOf(entry).length) return entry
      if (isInput(entry)) throw noImagesInCurrentTurn
    }
    cursor = page.next
  } while (cursor !== undefined)
  throw noImagesInCurrentTurn
}
