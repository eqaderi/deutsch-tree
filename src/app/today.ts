/**
 * Which day it is, as the learning engine counts days (`Day`): a whole
 * number that grows by one at the learner's own midnight. It is the number
 * of days from 1 January 1970 to the date on the learner's calendar, so the
 * saved due days mean the same dates on every device.
 *
 * The engine never asks for the day itself: a caller passes it in.
 */
import type { Day } from '../learning-engine/index.ts'

const MILLISECONDS_A_DAY = 24 * 60 * 60 * 1000

/** The day of a moment, on the calendar of this device. */
export function dayOf(moment: Date): Day {
  // The calendar date, read as a date of UTC: a whole number of days, whatever the time zone and its summer time.
  return Date.UTC(moment.getFullYear(), moment.getMonth(), moment.getDate()) / MILLISECONDS_A_DAY
}

/** Today. */
export function today(): Day {
  return dayOf(new Date())
}
