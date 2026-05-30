import { describe, expect, it } from "vitest";
import {
  eventId,
  eventSubjectId,
  eventTimestamp,
  labelsFromRecord,
  lifecycleStatus,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  parseEventSubjectId,
  primaryLocation,
  primaryPerformer,
  priorityFromRecord,
  queryWithConfiguredFilters,
  relationAreas,
  relationArtists,
  relationPlaces,
  statusFromRecord,
  subjectFromRecord,
  tagNames,
  titleFromRecord,
} from "./index";

const config = {
  apiUrl: "https://musicbrainz.org/ws/2",
  query: 'event:"Dominique A at Le Lieu Unique"',
  userAgent: "animus-test/0.1 (mailto:opensource@launchapp.dev)",
  limit: 25,
};

const event = {
  id: "bc58d881-0b8e-45de-bee7-5d4a03d71190",
  name: "Dominique A at Le Lieu Unique, April 2012",
  type: "Concert",
  score: 100,
  disambiguation: "",
  "life-span": { begin: "2012-04-12", end: "2012-04-12", ended: true },
  time: "20:30",
  aliases: [{ name: "Dominique A Nantes 2012", type: "Search hint" }],
  tags: [{ name: "live", count: 1 }],
  genres: [{ id: "eb0a3d34-0a6d-4307-a1dc-fc976025f66f", name: "chanson", count: 1 }],
  rating: { value: null, "votes-count": 0 },
  relations: [
    { type: "main performer", artist: { id: "8ae5648d-d9b7-4083-b538-17f71672990f", name: "Dominique A" } },
    { type: "held at", place: { id: "ab7fd308-da33-4d01-8bdb-d8238bb3842a", name: "Le Lieu Unique" } },
    { type: "held in", area: { id: "a069d837-defd-4267-8c29-7d7f290f79a4", name: "Nantes" } },
  ],
};

describe("MusicBrainz event helpers", () => {
  it("builds ids", () => {
    expect(eventSubjectId(event.id)).toBe("musicbrainz.event:bc58d881-0b8e-45de-bee7-5d4a03d71190");
    expect(parseEventSubjectId("musicbrainz.event:bc58d881-0b8e-45de-bee7-5d4a03d71190")).toBe(event.id);
    expect(() => parseEventSubjectId("musicbrainz.event:not-a-mbid")).toThrow(/expected id/);
  });

  it("maps events to subjects", () => {
    const subject = subjectFromRecord(config, event, "2026-05-30T07:00:00Z");
    expect(subject.id).toBe("musicbrainz.event:bc58d881-0b8e-45de-bee7-5d4a03d71190");
    expect(subject.kind).toBe("musicbrainz.event");
    expect(subject.title).toBe("Dominique A at Le Lieu Unique, April 2012");
    expect(subject.status).toBe("done");
    expect(subject.native_status).toBe("concert");
    expect(subject.assignee).toBe("Dominique A");
    expect(subject.priority).toBe(3);
    expect(subject.url).toBe("https://musicbrainz.org/event/bc58d881-0b8e-45de-bee7-5d4a03d71190");
    expect(subject.custom?.performers).toEqual(["Dominique A"]);
    expect(subject.custom?.places).toEqual(["Le Lieu Unique"]);
  });

  it("extracts event fields", () => {
    expect(eventId(event)).toBe(event.id);
    expect(titleFromRecord(event)).toBe("Dominique A at Le Lieu Unique, April 2012");
    expect(primaryPerformer(event)).toBe("Dominique A");
    expect(primaryLocation(event)).toBe("Le Lieu Unique");
    expect(relationArtists(event, "main performer")).toEqual(["Dominique A"]);
    expect(relationPlaces(event, "held at")).toEqual(["Le Lieu Unique"]);
    expect(relationAreas(event)).toEqual(["Nantes"]);
    expect(tagNames(event.genres)).toEqual(["chanson"]);
    expect(nativeStatus({ ...event, type: "Launch event" })).toBe("launch-event");
    expect(lifecycleStatus({ ...event, "life-span": { begin: "2027-01-01" } }, "2026-05-30")).toBe("upcoming");
    expect(statusFromRecord({ ...event, score: 57 })).toBe("in-progress");
    expect(priorityFromRecord({ ...event, "life-span": { begin: "2027-01-01" } }, "2026-05-30")).toBe(2);
    expect(eventTimestamp(event)).toBe("2012-04-12T00:00:00.000Z");
  });

  it("labels and filters records", () => {
    expect(labelsFromRecord(event, "2026-05-30")).toEqual([
      "musicbrainz",
      "event",
      "concert",
      "past",
      "type:Concert",
      "begin:2012-04-12",
      "end:2012-04-12",
      "time:20:30",
      "performer:dominique-a",
      "location:le-lieu-unique",
      "genre:chanson",
      "score:100",
    ]);
    expect(matchesConfiguredFilters({ ...config, localQuery: "Lieu Unique" }, event)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "does-not-match" }, event)).toBe(false);
    expect(matchesFilters(config, event, { labels_all: ["musicbrainz", "event"] })).toBe(true);
  });

  it("normalizes query filters", () => {
    expect(
      queryWithConfiguredFilters({
        ...config,
        type: "Concert",
        artist: "Dominique A",
        place: "Le Lieu Unique",
        area: "Nantes",
        begin: "2012-04-12",
        end: "2012-04-12",
      }),
    ).toBe('event:"Dominique A at Le Lieu Unique" AND type:Concert AND artist:"Dominique A" AND place:"Le Lieu Unique" AND area:Nantes AND begin:2012-04-12 AND end:2012-04-12');
  });
});
