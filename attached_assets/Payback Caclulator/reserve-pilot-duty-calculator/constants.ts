import { TripScenario } from './types';

export const SCENARIO_BUFFERS: Record<TripScenario, number> = {
  [TripScenario.STANDARD]: 9,
  [TripScenario.OCEAN_CROSSING]: 13,
  [TripScenario.LATE_OPS_CANCELLED]: 0,
};

export const BID_PERIODS_CONFIG = [
  { name: 'January', start: { month: 0, day: 1 }, end: { month: 0, day: 30 } },
  { name: 'February', start: { month: 0, day: 31 }, end: { month: 2, day: 1 } },
  { name: 'March', start: { month: 2, day: 2 }, end: { month: 2, day: 31 } },
  { name: 'April', start: { month: 3, day: 1 }, end: { month: 4, day: 1 } },
  { name: 'May', start: { month: 4, day: 2 }, end: { month: 5, day: 1 } }, // Assumed June 1st based on June start
  { name: 'June', start: { month: 5, day: 2 }, end: { month: 6, day: 1 } },
  { name: 'July', start: { month: 6, day: 2 }, end: { month: 6, day: 31 } },
  { name: 'August', start: { month: 7, day: 1 }, end: { month: 7, day: 30 } },
  { name: 'September', start: { month: 7, day: 31 }, end: { month: 8, day: 30 } },
  { name: 'October', start: { month: 9, day: 1 }, end: { month: 9, day: 31 } },
  { name: 'November', start: { month: 10, day: 1 }, end: { month: 10, day: 30 } },
  { name: 'December', start: { month: 11, day: 1 }, end: { month: 11, day: 31 } },
];

export const PILOT_RULES_TEXT = `
Your job is to determine when the pilot is back on duty as a reserve pilot. A reserve pilot is on reserve always, except when on an X-day (off day). A reserve pilot may opt in to flying on an X-day via an inverse assignment (IA), Green Slip (GS) or Reroute. In these scenarios, a pilot may be working on an x-day, which entitles the pilot to receive a "payback day", an additional off-day, based on the length of trip and the number of x-days interrupted by the trip. In short, if a pilot volunteers on an off day, they will receive an additional day off immediately following the trip. To deterimine this, we need to know how many X-days were interrupted by the trip, and the designation of days following the trips. Are they also X-days or are they reserve days?

A reserve pilot who flies on an X-day due to IA, GS, or reroute will be given nine hours free of duty upon his release, at which point their X-day(s) will begin and continue until they have received 24 hours free of duty for interrupted and remaining X-day in their scheduled block.

Exceptions:
• If the reserve pilot was flying an ocean crossing, his X-day(s) will begin 13 hours after their release
• If the reserve pilot flew into an X-day due to late operations or if his IA or GS was cancelled, their X-day(s) will begin immediately upon their release

BANKING PAYBACK DAYS (MONTH TRANSITION):
If the calculated payback period (Rest Start to Back On Duty) extends into the next Bid Period (month), the pilot cannot shift Reserve days back. Instead, they receive "Payback Days" in their bank for future use.

Bid Periods are defined as:
January: Jan 1 - Jan 30
February: Jan 31 - Mar 1
March: Mar 2 - Mar 31
April: Apr 1 - May 1
May: May 2 - June 1
June: June 2 - July 1
July: July 2 - July 31
August: Aug 1 - Aug 30
September: Aug 31 - Sep 30
October: Oct 1 - Oct 31
November: Nov 1 - Nov 30
December: Dec 1 - Dec 31

Calculation for Banked Days:
If the Back On Duty time falls in the next bid period, calculate the number of WHOLE days interrupted in that new period. Any partial day in the new period counts as a full banked day.
Example: Back on duty at noon on the 1st day of the new period = 1 Banked Day.
`;
