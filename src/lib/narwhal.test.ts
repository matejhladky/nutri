import { describe, expect, it } from "vitest";
import { PLAY_DEAD_CHANCE, narwhalMood, playsDead, studyStreak, type NarwhalMood } from "./narwhal";

// December: Prague is UTC+1.
const DAY = new Date("2026-12-22T09:00:00Z"); // 10:00, study day 2026-12-22
const LATE = new Date("2026-12-22T22:30:00Z"); // 23:30, same study day
const AFTER_MIDNIGHT = new Date("2026-12-23T01:00:00Z"); // 02:00, still study day 2026-12-22
const MORNING = new Date("2026-12-23T05:30:00Z"); // 06:30, study day 2026-12-23

const mood = (over: Partial<Parameters<typeof narwhalMood>[0]>) =>
  narwhalMood({ now: DAY, todayCards: 0, answersByDay: { "2026-12-21": 30 }, goalReached: false, examDay: false, ...over });

describe("the narwhal's mood", () => {
  it("waits for her by day before she starts", () => {
    expect(mood({})).toEqual({ ambient: "waiting", moment: null, streak: 1 });
  });

  it("works along while she is in the middle of the plan, at night too", () => {
    const busy = { todayCards: 12, answersByDay: { "2026-12-21": 30, "2026-12-22": 12 } };
    expect(mood(busy)).toMatchObject({ ambient: "busy", moment: null, streak: 2 });
    expect(mood({ ...busy, now: LATE }).ambient).toBe("busy");
    expect(mood({ ...busy, now: AFTER_MIDNIGHT }).ambient).toBe("busy");
  });

  it("celebrates the finished plan, then rejoices by day or goes to sleep at night", () => {
    const done = { todayCards: 40, goalReached: true, answersByDay: { "2026-12-22": 40 } };
    expect(mood(done)).toEqual({ ambient: "happy", moment: "celebrate", streak: 1 });
    expect(mood({ ...done, now: LATE })).toMatchObject({ ambient: "sleepy", moment: "celebrate" });
  });

  it("doesn't celebrate a day with nothing planned that she hasn't studied", () => {
    expect(mood({ goalReached: true })).toMatchObject({ ambient: "waiting", moment: null });
  });

  it("sleeps at night when she isn't in the middle of the plan, and wakes at six", () => {
    expect(mood({ now: LATE }).ambient).toBe("sleepy");
    expect(mood({ now: AFTER_MIDNIGHT }).ambient).toBe("sleepy");
    expect(mood({ now: MORNING, answersByDay: { "2026-12-22": 30 } }).ambient).toBe("waiting");
  });

  it("greets her the first time and after two days without studying, not after one", () => {
    expect(mood({ answersByDay: {} }).moment).toBe("greet");
    expect(mood({ answersByDay: { "2026-12-19": 25 } }).moment).toBe("greet");
    expect(mood({ answersByDay: { "2026-12-20": 25 } }).moment).toBeNull();
    // Once she has started today there is nothing to greet.
    expect(mood({ answersByDay: { "2026-12-22": 3 }, todayCards: 3 }).moment).toBeNull();
  });

  it("cheers on exam day", () => {
    expect(mood({ examDay: true }).moment).toBe("cheer");
    expect(mood({ examDay: true, todayCards: 10, goalReached: true }).moment).toBe("cheer");
  });
});

describe("the study streak", () => {
  it("counts days in a row up to today, or up to yesterday before she starts", () => {
    const days = { "2026-12-22": 5, "2026-12-21": 20, "2026-12-20": 31, "2026-12-18": 12 };
    expect(studyStreak(days, DAY)).toBe(3);
    expect(studyStreak({ "2026-12-21": 20, "2026-12-20": 31 }, DAY)).toBe(2);
    expect(studyStreak({ "2026-12-20": 31 }, DAY)).toBe(0);
    expect(studyStreak({}, DAY)).toBe(0);
  });

  it("follows the study day, which starts at four in the morning", () => {
    expect(studyStreak({ "2026-12-22": 5, "2026-12-21": 9 }, AFTER_MIDNIGHT)).toBe(2);
  });
});

describe("playing dead on opening the app", () => {
  const mood = (ambient: NarwhalMood["ambient"], moment: NarwhalMood["moment"] = null): NarwhalMood => ({ ambient, moment, streak: 0 });
  const LOW = PLAY_DEAD_CHANCE / 2;

  it("happens now and then, whether she is waiting, mid-plan or back after a break", () => {
    expect(playsDead(mood("waiting"), LOW)).toBe(true);
    expect(playsDead(mood("busy"), LOW)).toBe(true);
    expect(playsDead(mood("waiting", "greet"), LOW)).toBe(true);
    expect(playsDead(mood("happy"), LOW)).toBe(true);
    expect(playsDead(mood("waiting"), PLAY_DEAD_CHANCE)).toBe(false);
    expect(playsDead(mood("busy"), 0.99)).toBe(false);
  });

  it("not while it sleeps, nor instead of celebrating the finished plan or cheering on exam day", () => {
    expect(playsDead(mood("sleepy"), LOW)).toBe(false);
    expect(playsDead(mood("happy", "celebrate"), LOW)).toBe(false);
    expect(playsDead(mood("sleepy", "celebrate"), LOW)).toBe(false);
    expect(playsDead(mood("waiting", "cheer"), LOW)).toBe(false);
  });
});
