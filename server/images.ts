import type { ConversationId, EntryRecord } from '@earendil-works/pi-durable'
import type { Op } from '@earendil-works/chord/delta'
import type { JsonValue } from '@earendil-works/chord/json'
import type { LinkedImage, StreamedView } from '../shared/protocol.ts'
import { imageMimeTypes } from '../shared/protocol.ts'

export const imagePath = /^\/api\/conversations\/(\d+)\/entries\/(\d+)\/images\/(\d+)$/

export function linkImages(conversationId: ConversationId, entry: EntryRecord): EntryRecord {
  let index = 0
  let linked = false
  const model = entry.model?.map((message) => {
    if (
      (message.role !== 'user' && message.role !== 'toolResult') ||
      typeof message.content === 'string'
    )
      return message
    const content = message.content.map((block) => {
      if (block.type !== 'image') return block
      const at = index++
      if (!imageMimeTypes.includes(block.mimeType)) return block
      linked = true
      const image: LinkedImage = {
        type: 'image',
        mimeType: block.mimeType,
        url: `/api/conversations/${conversationId}/entries/${entry.id}/images/${at}`,
      }
      return image as unknown as typeof block
    })
    return { ...message, content }
  })
  return linked ? { ...entry, model } : entry
}

export function linkView(conversationId: ConversationId, view: StreamedView): StreamedView {
  return { ...view, entries: view.entries.map((entry) => linkImages(conversationId, entry)) }
}

const json = (value: unknown) => value as JsonValue

function linkOp(conversationId: ConversationId, op: Op): Op | undefined {
  const entry = (value: JsonValue) =>
    json(linkImages(conversationId, value as unknown as EntryRecord))
  if (op[0] === 'r') return ['r', json(linkView(conversationId, op[1] as unknown as StreamedView))]
  if (op[0] === 'p' && op[1].length === 1 && op[1][0] === 'entries')
    return ['p', op[1], op[2], op[3], op[4].map(entry)]
  if (op[0] === 's' && op[1].length === 2 && op[1][0] === 'entries')
    return ['s', op[1], entry(op[2])]
  return op[1][0] === 'entries' ? undefined : op
}

export function linkOps(
  conversationId: ConversationId,
  ops: readonly Op[],
  view: StreamedView,
): readonly Op[] {
  const linked = ops.map((op) => linkOp(conversationId, op))
  return linked.every((op) => op !== undefined)
    ? linked
    : [['r', json(linkView(conversationId, view))]]
}
