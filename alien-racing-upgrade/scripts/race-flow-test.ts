/** Regression test for the available single-track race state machine only. */
import { RaceManager, type RaceEvent } from "../src/game/race";
import { Track } from "../src/game/track";

const memory = new Map<string, string>();
(globalThis as any).window = { localStorage: {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => memory.set(key, value),
}};
const assert = (condition: boolean, message: string) => {
  if (!condition) throw new Error(message);
  console.log("PASS  " + message);
};
const track = new Track();
const race = new RaceManager();
for (let run = 1; run <= 3; run++) {
  const events: RaceEvent[] = [];
  race.beginCountdown(); // explicit user action (start or race again)
  for (let i = 0; i < 200; i++) race.update(1 / 60, 0.985, track, events);
  assert(race.state === "racing" && events.filter(e => e.type === "go").length === 1,
    `race ${run}: countdown produces exactly one start`);
  race.update(1 / 60, 0.005, track, events); // leave the starting grid
  for (let lap = 0; lap < 3; lap++) {
    for (let i = 1; i < 100; i++) race.update(1 / 60, i / 100, track, events);
    race.update(1 / 60, 0.005, track, events);
  }
  assert(race.state === "finished" && race.lapTimes.length === 3 && events.filter(e => e.type === "finish").length === 1,
    `race ${run}: one finish event and exactly three laps`);
  for (let i = 0; i < 1200; i++) race.update(1 / 60, (i % 100) / 100, track, events);
  assert(race.state === "finished" && race.lapTimes.length === 3 && events.filter(e => e.type === "finish").length === 1,
    `race ${run}: results remain stable without auto-start or repeated finish`);
  assert(new RaceManager().bestLap === race.bestLap && race.bestLap !== null,
    `race ${run}: saved best lap survives a new manager`);
}
console.log("PASS  Three explicit consecutive runs of the ZIP's solo race; campaign flow is not present here.");
