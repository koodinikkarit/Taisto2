import { CronExpressionParser } from "cron-parser";

const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const maxDelay = 2 ** 31 - 1;

// Keep the server's local time zone, including DST. Cron rules may be months
// apart, but a Node timeout can only span about 25 days.
export function scheduleJob(rule, action) {
  if (typeof rule !== "string" || !rule.trim() || rule.length > 512) return null;
  let expression;
  let handle;
  function arm(time) {
    handle = setTimeout(() => {
      if (Date.now() < time) return arm(time);
      expression.reset(new Date());
      arm(expression.next().getTime());
      action();
    }, Math.min(maxDelay, Math.max(0, time - Date.now())));
  }
  try {
    expression = CronExpressionParser.parse(rule);
    arm(expression.next().getTime());
  } catch {
    // As with node-schedule, a malformed rule does not create a job.
    return null;
  }
  return { cancel: () => clearTimeout(handle) };
}

export function scheduleWeekly(timer, action) {
  const { hours, minutes } = timer;
  if (!Number.isInteger(hours) || hours < 0 || hours > 23 ||
      !Number.isInteger(minutes) || minutes < 0 || minutes > 59) return null;
  const days = weekdays.flatMap((day, index) => timer[day] ? [index] : []);
  if (!days.length) return null;
  return scheduleJob(`0 ${minutes} ${hours} * * ${days.join(",")}`, action);
}
