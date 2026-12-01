const express = require("express");
const Door = require("../models/door");
const Answer = require("../models/answer");
const Winner = require("../models/winner");
const { requireLogin } = require("../middleware/auth");
const { doorState, formatDay } = require("../utils/time");

const router = express.Router();

// ---------- The overview with all 24 doors ----------

router.get("/calendar", async (req, res) => {
    const doors = await Door.find().sort({ day: 1 }).select("day opensAt").lean();

    // Add the state to every door. The view only shows; the server decides.
    const doorsWithState = doors.map((door) => ({ ...door, state: doorState(door) }));

    res.render("calendar", { title: "Julekalender", activePage: "calendar", doors: doorsWithState });
});

// ---------- One door ----------

// Finds the door from the address, e.g. /calendar/5 → day 5.
// Returns null if the day is not a number from 1 to 24 or the door does not exist.
async function findDoor(dayParam) {
    const day = Number(dayParam);
    if (!Number.isInteger(day) || day < 1 || day > 24) return null;
    return Door.findOne({ day }).lean();
}

// Collects everything the door page needs and shows it.
// Used both by GET (just looking) and by POST (after sending an answer with an error).
async function showDoor(req, res, door, error = null) {
    const state = doorState(door);

    // A locked door shows only "opens on ..." – the content is never sent to the browser
    if (state === "locked") {
        return res.status(403).render("door-locked", {
            title: `Luke ${door.day}`,
            activePage: "calendar",
            door,
            opensOn: formatDay(door)
        });
    }

    // The logged-in user's own answer, if there is one
    const myAnswer = req.user ? await Answer.findOne({ door: door._id, user: req.user._id }).lean() : null;

    // populate("user", "name") = replace the user id with the user document, but only the name
    const winner = state === "past"
        ? await Winner.findOne({ door: door._id }).populate("user", "name").lean()
        : null;

    res.status(error ? 400 : 200).render("door", {
        title: `Luke ${door.day}`,
        activePage: "calendar",
        door,
        state,
        myAnswer,
        winner,
        error
    });
}

router.get("/calendar/:day", async (req, res, next) => {
    const door = await findDoor(req.params.day);
    if (!door) return next(); // next() without a route left → the 404 page

    await showDoor(req, res, door);
});

// ---------- Sending an answer ----------

// requireLogin runs first: not logged in → sent to /login
router.post("/calendar/:day/answer", requireLogin, async (req, res, next) => {
    const door = await findDoor(req.params.day);
    if (!door) return next();

    // Answers only on the door's own day. Checked here on the server,
    // because anyone can send a POST without using our page.
    if (doorState(door) !== "open") {
        return showDoor(req, res, door, "Du kan bare svare på dagens luke.");
    }

    const text = String(req.body.answer || "").trim();
    if (text.length === 0 || text.length > 500) {
        return showDoor(req, res, door, "Svaret må være mellom 1 og 500 tegn.");
    }

    try {
        await Answer.create({ door: door._id, user: req.user._id, text });
    } catch (error) {
        if (error.code === 11000) {
            // The unique index (door + user) said no: already answered
            return showDoor(req, res, door, "Du har allerede svart på denne luken.");
        }
        throw error;
    }

    // Post/Redirect/Get: after a POST we send the browser to a normal GET page.
    // Then pressing F5 just reloads the page instead of sending the answer again.
    res.redirect(`/calendar/${door.day}`);
});

module.exports = router;
