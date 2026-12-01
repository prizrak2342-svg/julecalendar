// Everything about "what time is it" and "can this door be opened" lives here,
// so the rule is written in ONE place only.

const ONE_DAY = 24 * 60 * 60 * 1000; // milliseconds in a day

// The current time.
// While developing you can pretend it is another date by setting DEV_DATE in .env,
// for example DEV_DATE=2026-12-05T10:00:00+01:00. It is ignored in production.
function now() {
    if (process.env.NODE_ENV === "development" && process.env.DEV_DATE) {
        return new Date(process.env.DEV_DATE);
    }
    return new Date();
}

// "locked" = not open yet, "open" = today's door, "past" = an earlier day
function doorState(door, currentTime = now()) {
    const opens = door.opensAt.getTime();
    const closes = opens + ONE_DAY;
    const time = currentTime.getTime();

    if (time < opens) return "locked";
    if (time < closes) return "open";
    return "past";
}

// "5. desember" for the locked-door message
function formatDay(door) {
    return `${door.day}. desember`;
}

module.exports = { now, doorState, formatDay };
