import { createId } from '../../../services/idService'
import { DEFAULT_STAFF_CONTENT, DEFAULT_STAFF_SETTINGS, STAFF_BLOCK_TYPE, type StaffBlockData } from './types'

export function createStaffBlock(): StaffBlockData {
  return {
    id: createId('block'),
    type: STAFF_BLOCK_TYPE,
    content: {
      ...DEFAULT_STAFF_CONTENT,
      timeSignature: { ...DEFAULT_STAFF_CONTENT.timeSignature },
      measures: [{ id: createId('measure'), events: [] }],
    },
    settings: { ...DEFAULT_STAFF_SETTINGS, expectedBeatMarkers: [] },
  }
}
