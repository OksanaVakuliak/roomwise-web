import { makeElementCatalog, pinnedRoomLayoutInput } from '@/test/fixtures';
import type { MockReply, MockStore } from './routes';

export const pinnedRoom = pinnedRoomLayoutInput;

export const elementsReply = (mode: MockStore['elements']): MockReply =>
  mode === 'error'
    ? { status: 500, body: { error: { code: 'INTERNAL' } } }
    : { status: 200, body: makeElementCatalog(), etag: true };
