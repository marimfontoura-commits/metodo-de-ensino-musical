import { createId } from '../../../services/idService'
import type { StaffEvent, StaffMeasure } from './types'

export function duplicateStaffEvent(event: StaffEvent): StaffEvent {
  return { ...event, id: createId(`staff-${event.type}`) }
}

export function duplicateStaffMeasure(measure: StaffMeasure): StaffMeasure {
  return {
    id: createId('measure'),
    events: measure.events.map(duplicateStaffEvent),
  }
}
