export const TripScenario = {
  STANDARD: 'STANDARD',
  OCEAN_CROSSING: 'OCEAN_CROSSING',
  LATE_OPS_CANCELLED: 'LATE_OPS_CANCELLED',
};

export const SCENARIO_BUFFERS = {
  [TripScenario.STANDARD]: 9,
  [TripScenario.OCEAN_CROSSING]: 13,
  [TripScenario.LATE_OPS_CANCELLED]: 0,
};

export const BID_PERIODS_CONFIG = [
  { name: 'January', start: { month: 0, day: 1 }, end: { month: 0, day: 30 } },
  { name: 'February', start: { month: 0, day: 31 }, end: { month: 2, day: 1 } },
  { name: 'March', start: { month: 2, day: 2 }, end: { month: 2, day: 31 } },
  { name: 'April', start: { month: 3, day: 1 }, end: { month: 4, day: 1 } },
  { name: 'May', start: { month: 4, day: 2 }, end: { month: 5, day: 1 } },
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

const getBidPeriodDates = (year, config) => {
  const start = new Date(year, config.start.month, config.start.day, 0, 0, 0);
  const end = new Date(year, config.end.month, config.end.day, 23, 59, 59, 999);
  return { start, end };
};

const getCurrentBidPeriod = (date) => {
  const year = date.getFullYear();
  
  for (let i = 0; i < BID_PERIODS_CONFIG.length; i++) {
    const period = BID_PERIODS_CONFIG[i];
    const { start, end } = getBidPeriodDates(year, period);
    if (date >= start && date <= end) {
      return { name: period.name, end, index: i, year };
    }
  }

  const prevYear = year - 1;
  for (let i = 0; i < BID_PERIODS_CONFIG.length; i++) {
    const period = BID_PERIODS_CONFIG[i];
    const { start, end } = getBidPeriodDates(prevYear, period);
    if (date >= start && date <= end) {
      return { name: period.name, end, index: i, year: prevYear };
    }
  }

  return { name: 'Unknown', end: date, index: -1, year };
};

export const calculateBankedDays = (startTime, endTime) => {
  let bankedDays = 0;
  let nextBidPeriodName = null;
  
  const currentPeriod = getCurrentBidPeriod(startTime);
  
  if (endTime > currentPeriod.end) {
    const msInOverlap = endTime.getTime() - currentPeriod.end.getTime();
    const hoursInOverlap = msInOverlap / (1000 * 60 * 60);
    bankedDays = Math.ceil(hoursInOverlap / 24);

    const nextIndex = (currentPeriod.index + 1) % 12;
    nextBidPeriodName = BID_PERIODS_CONFIG[nextIndex].name;
  }
  
  return { bankedDays, nextBidPeriodName };
};

export const calculateBackOnDuty = (releaseTime, scenario, interruptedDays, remainingDays) => {
  const releaseDate = new Date(releaseTime);
  const bufferHours = SCENARIO_BUFFERS[scenario];
  
  const restStartTime = new Date(releaseDate.getTime() + bufferHours * 60 * 60 * 1000);
  const totalOffHours = (interruptedDays + remainingDays) * 24;
  const backOnDutyTime = new Date(restStartTime.getTime() + totalOffHours * 60 * 60 * 1000);

  const { bankedDays, nextBidPeriodName } = calculateBankedDays(restStartTime, backOnDutyTime);
  const currentPeriod = getCurrentBidPeriod(restStartTime);

  return {
    releaseTime: releaseDate,
    bufferHours,
    restStartTime,
    totalOffHours,
    backOnDutyTime,
    interruptedDays,
    remainingDays,
    bankedDays,
    currentBidPeriodName: currentPeriod.name,
    nextBidPeriodName,
  };
};

export const calculateInterruptedPBDays = (tripStartTime, prEndTime) => {
  const start = new Date(tripStartTime);
  const end = new Date(prEndTime);
  if (!tripStartTime || !prEndTime || isNaN(start) || isNaN(end) || end <= start) return 0;
  const diffMs = end.getTime() - start.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
};

export const formatDate = (date) => {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
};

export const formatTime = (date) => {
  return new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
};

export const formatDateTime = (date) => {
  return `${formatDate(date)} at ${formatTime(date)}`;
};
