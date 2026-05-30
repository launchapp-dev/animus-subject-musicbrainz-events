import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-musicbrainz-events";
const VERSION = "0.1.0";
const SUBJECT_KIND = "musicbrainz.event";
const DEFAULT_API_URL = "https://musicbrainz.org/ws/2";
const DEFAULT_QUERY = 'event:"Dominique A at Le Lieu Unique"';
const DEFAULT_USER_AGENT = `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`;

interface Config {
  apiUrl: string;
  query: string;
  type?: string;
  artist?: string;
  place?: string;
  area?: string;
  begin?: string;
  end?: string;
  userAgent: string;
  localQuery?: string;
  limit: number;
}

interface MusicBrainzAlias {
  name?: string;
  "sort-name"?: string;
  type?: string;
  locale?: string;
  primary?: boolean | null;
}

interface MusicBrainzTag {
  count?: number;
  id?: string;
  name?: string;
  disambiguation?: string;
}

interface MusicBrainzRating {
  value?: number | null;
  "votes-count"?: number;
}

interface MusicBrainzRelationArtist {
  id?: string;
  name?: string;
  "sort-name"?: string;
  disambiguation?: string;
  type?: string;
  country?: string;
}

interface MusicBrainzRelationPlace {
  id?: string;
  name?: string;
  disambiguation?: string;
}

interface MusicBrainzRelationArea {
  id?: string;
  name?: string;
  "sort-name"?: string;
  disambiguation?: string;
}

interface MusicBrainzRelation {
  type?: string;
  direction?: string;
  artist?: MusicBrainzRelationArtist;
  place?: MusicBrainzRelationPlace;
  area?: MusicBrainzRelationArea;
}

interface MusicBrainzLifeSpan {
  begin?: string;
  end?: string;
  ended?: boolean | null;
}

interface MusicBrainzEvent {
  id?: string;
  name?: string;
  type?: string | null;
  score?: number;
  disambiguation?: string | null;
  "life-span"?: MusicBrainzLifeSpan;
  time?: string | null;
  aliases?: MusicBrainzAlias[];
  tags?: MusicBrainzTag[];
  genres?: MusicBrainzTag[];
  rating?: MusicBrainzRating;
  relations?: MusicBrainzRelation[];
}

interface MusicBrainzEventSearchResponse {
  created?: string;
  count?: number;
  offset?: number;
  events?: MusicBrainzEvent[];
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("MUSICBRAINZ_API_URL"), DEFAULT_API_URL),
    query: optionalEnv("MUSICBRAINZ_EVENT_QUERY") ?? DEFAULT_QUERY,
    type: optionalEnv("MUSICBRAINZ_EVENT_TYPE"),
    artist: optionalEnv("MUSICBRAINZ_EVENT_ARTIST"),
    place: optionalEnv("MUSICBRAINZ_EVENT_PLACE"),
    area: optionalEnv("MUSICBRAINZ_EVENT_AREA"),
    begin: optionalEnv("MUSICBRAINZ_EVENT_BEGIN"),
    end: optionalEnv("MUSICBRAINZ_EVENT_END"),
    userAgent: optionalEnv("MUSICBRAINZ_USER_AGENT") ?? DEFAULT_USER_AGENT,
    localQuery: optionalEnv("MUSICBRAINZ_EVENT_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("MUSICBRAINZ_EVENT_LIMIT"), 25, 100),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function eventSubjectId(id: string): string {
  return `${SUBJECT_KIND}:${encodePart(id)}`;
}

function parseEventSubjectId(id: string): string {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const mbid = decodePart(raw).trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(mbid)) {
    throw new Error(`expected id '${SUBJECT_KIND}:<event-mbid>', got '${id}'`);
  }
  return mbid;
}

function eventId(record: MusicBrainzEvent): string {
  return record.id ?? "";
}

function tagNames(tags: MusicBrainzTag[] | undefined): string[] {
  return [...new Set((tags ?? []).map((tag) => tag.name).filter((name): name is string => Boolean(name)))];
}

function normalizedType(value: string | null | undefined): string {
  return value?.toLowerCase().replace(/\s+/g, "-") ?? "event";
}

function normalizedLabel(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function relationArtists(record: MusicBrainzEvent, relationType?: string): string[] {
  const names = (record.relations ?? [])
    .filter((relation) => !relationType || relation.type === relationType)
    .map((relation) => relation.artist?.name)
    .filter((name): name is string => Boolean(name));
  return [...new Set(names)];
}

function relationPlaces(record: MusicBrainzEvent, relationType?: string): string[] {
  const names = (record.relations ?? [])
    .filter((relation) => !relationType || relation.type === relationType)
    .map((relation) => relation.place?.name)
    .filter((name): name is string => Boolean(name));
  return [...new Set(names)];
}

function relationAreas(record: MusicBrainzEvent, relationType?: string): string[] {
  const names = (record.relations ?? [])
    .filter((relation) => !relationType || relation.type === relationType)
    .map((relation) => relation.area?.name)
    .filter((name): name is string => Boolean(name));
  return [...new Set(names)];
}

function primaryPerformer(record: MusicBrainzEvent): string | undefined {
  return relationArtists(record, "main performer")[0] ?? relationArtists(record)[0];
}

function primaryLocation(record: MusicBrainzEvent): string | undefined {
  return relationPlaces(record, "held at")[0] ?? relationPlaces(record)[0] ?? relationAreas(record)[0];
}

function nativeStatus(record: MusicBrainzEvent): string {
  return normalizedType(record.type);
}

function eventTimestamp(record: MusicBrainzEvent, fallback = new Date().toISOString()): string {
  const begin = record["life-span"]?.begin;
  if (!begin) return fallback;
  if (/^\d{4}-\d{2}-\d{2}$/.test(begin)) return `${begin}T00:00:00.000Z`;
  const parsed = new Date(begin);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed.toISOString();
}

function lifecycleStatus(record: MusicBrainzEvent, today = new Date().toISOString().slice(0, 10)): "current" | "upcoming" | "past" | "undated" {
  const lifeSpan = record["life-span"];
  const begin = lifeSpan?.begin;
  const end = lifeSpan?.end;
  if (begin && begin > today) return "upcoming";
  if (end && end < today) return "past";
  if (begin && begin <= today && (!end || end >= today)) return end ? "current" : "past";
  if (lifeSpan?.ended === true) return "past";
  return "undated";
}

function statusFromRecord(record: MusicBrainzEvent, today = new Date().toISOString().slice(0, 10)): SubjectStatus {
  if ((record.score ?? 100) < 70) return "in-progress";
  const lifecycle = lifecycleStatus(record, today);
  if (lifecycle === "current") return "in-progress";
  if (lifecycle === "past") return "done";
  return "ready";
}

function priorityFromRecord(record: MusicBrainzEvent, today = new Date().toISOString().slice(0, 10)): number {
  const lifecycle = lifecycleStatus(record, today);
  if (lifecycle === "current") return 1;
  if (lifecycle === "upcoming") return 2;
  if ((record.score ?? 100) < 70) return 2;
  return 3;
}

function titleFromRecord(record: MusicBrainzEvent): string {
  return record.name ?? eventId(record);
}

function labelsFromRecord(record: MusicBrainzEvent, today = new Date().toISOString().slice(0, 10)): string[] {
  const labels = new Set<string>(["musicbrainz", "event", nativeStatus(record), lifecycleStatus(record, today)]);
  if (record.type) labels.add(`type:${record.type}`);
  const begin = record["life-span"]?.begin;
  const end = record["life-span"]?.end;
  if (begin) labels.add(`begin:${begin}`);
  if (end) labels.add(`end:${end}`);
  if (record.time) labels.add(`time:${record.time}`);
  const performer = normalizedLabel(primaryPerformer(record));
  const location = normalizedLabel(primaryLocation(record));
  if (performer) labels.add(`performer:${performer}`);
  if (location) labels.add(`location:${location}`);
  for (const genre of tagNames(record.genres).slice(0, 3)) labels.add(`genre:${genre}`);
  if (record.score !== undefined) labels.add(`score:${Math.floor(record.score / 10) * 10}`);
  return [...labels];
}

function subjectFromRecord(config: Config, record: MusicBrainzEvent, fetchedAt = new Date().toISOString(), today = fetchedAt.slice(0, 10)): Subject {
  const performers = relationArtists(record, "main performer");
  const places = relationPlaces(record);
  const areas = relationAreas(record);
  const date = record["life-span"]?.begin;
  const location = primaryLocation(record);
  return {
    id: eventSubjectId(eventId(record)),
    kind: SUBJECT_KIND,
    title: titleFromRecord(record),
    description: [record.type, date, record.time, location, record.disambiguation].filter(Boolean).join(" ") || `MusicBrainz event ${eventId(record)}`,
    status: statusFromRecord(record, today),
    created_at: eventTimestamp(record, fetchedAt),
    updated_at: fetchedAt,
    labels: labelsFromRecord(record, today),
    assignee: primaryPerformer(record) ?? location,
    url: eventId(record) ? `https://musicbrainz.org/event/${eventId(record)}` : undefined,
    native_status: nativeStatus(record),
    priority: priorityFromRecord(record, today),
    custom: {
      mbid: eventId(record),
      name: record.name,
      type: record.type,
      score: record.score,
      disambiguation: record.disambiguation,
      life_span: record["life-span"],
      time: record.time,
      aliases: record.aliases,
      tags: record.tags,
      genres: record.genres,
      rating: record.rating,
      relations: record.relations,
      performers,
      places,
      areas,
      query: queryWithConfiguredFilters(config),
      raw: record,
    },
  };
}

function luceneField(field: string, value: string): string {
  if (/^[A-Za-z0-9_.:-]+$/.test(value)) return `${field}:${value}`;
  return `${field}:"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function queryWithConfiguredFilters(config: Config): string {
  const parts = [config.query];
  if (config.type) parts.push(luceneField("type", config.type));
  if (config.artist) parts.push(luceneField("artist", config.artist));
  if (config.place) parts.push(luceneField("place", config.place));
  if (config.area) parts.push(luceneField("area", config.area));
  if (config.begin) parts.push(luceneField("begin", config.begin));
  if (config.end) parts.push(luceneField("end", config.end));
  return parts.join(" AND ");
}

function matchesConfiguredFilters(config: Config, record: MusicBrainzEvent): boolean {
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    record.id,
    record.name,
    record.type,
    record.disambiguation,
    record.time,
    record["life-span"]?.begin,
    record["life-span"]?.end,
    record.aliases?.map((alias) => alias.name).join(" "),
    record.tags?.map((tag) => tag.name).join(" "),
    record.genres?.map((genre) => genre.name).join(" "),
    record.relations?.map((relation) => [relation.type, relation.artist?.id, relation.artist?.name, relation.place?.id, relation.place?.name, relation.area?.id, relation.area?.name].filter(Boolean).join(" ")).join(" "),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, record: MusicBrainzEvent, params: SubjectListParams): boolean {
  if (!eventId(record) || !matchesConfiguredFilters(config, record)) return false;
  const subject = subjectFromRecord(config, record);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

function listLimit(params: SubjectListParams, fallback: number): number {
  const value = params.limit;
  if (value === undefined || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(Math.trunc(value), fallback);
}

class MusicBrainzEventsClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, query: Record<string, string | number | undefined> = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
      try {
        const response = await fetch(url, {
          headers: {
            Accept: "application/json",
            "User-Agent": this.config.userAgent,
          },
        });
        const text = await response.text();
        if (response.status === 503 || response.status === 429) {
          lastError = new Error(`MusicBrainz API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
          continue;
        }
        if (!response.ok) throw new Error(`MusicBrainz API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
        return JSON.parse(text) as T;
      } catch (err) {
        lastError = err;
        if (attempt === 2) break;
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  }

  async list(limit = this.config.limit): Promise<MusicBrainzEvent[]> {
    const response = await this.requestJson<MusicBrainzEventSearchResponse>("/event/", {
      query: queryWithConfiguredFilters(this.config),
      fmt: "json",
      limit,
    });
    return response.events ?? [];
  }

  async get(id: string): Promise<MusicBrainzEvent> {
    return this.requestJson<MusicBrainzEvent>(`/event/${encodePart(id)}`, {
      fmt: "json",
      inc: "aliases+tags+genres+ratings+artist-rels+place-rels+area-rels",
    });
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: MusicBrainzEventsClient; config: Config } | null = null;
  const runtime = (): { client: MusicBrainzEventsClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new MusicBrainzEventsClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.list(listLimit(params, config.limit));
      return {
        subjects: records.filter((record) => matchesFilters(config, record, params)).map((record) => subjectFromRecord(config, record)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      return subjectFromRecord(config, await client.get(parseEventSubjectId(params.id)));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["concert", "festival", "launch-event", "award-ceremony", "event"],
        status_dispatch_hints: [
          { native_status: "concert", status: "ready" },
          { native_status: "festival", status: "ready" },
        ],
        custom_fields: ["mbid", "name", "type", "score", "disambiguation", "life_span", "time", "aliases", "tags", "genres", "rating", "relations", "performers", "places", "areas", "query", "raw"],
      };
    },
    async health() {
      try {
        const { client, config } = runtime();
        await client.list(Math.min(1, config.limit));
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  MusicBrainzEventsClient,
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
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "MusicBrainz event search subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "MUSICBRAINZ_EVENT_QUERY", description: `Optional MusicBrainz Lucene event query. Defaults to ${DEFAULT_QUERY}.`, required: false },
    { name: "MUSICBRAINZ_EVENT_TYPE", description: "Optional MusicBrainz event type filter appended to the event query, such as Concert.", required: false },
    { name: "MUSICBRAINZ_EVENT_ARTIST", description: "Optional artist name filter appended to the event query.", required: false },
    { name: "MUSICBRAINZ_EVENT_PLACE", description: "Optional place name filter appended to the event query.", required: false },
    { name: "MUSICBRAINZ_EVENT_AREA", description: "Optional area name filter appended to the event query.", required: false },
    { name: "MUSICBRAINZ_EVENT_BEGIN", description: "Optional event begin date filter appended to the event query.", required: false },
    { name: "MUSICBRAINZ_EVENT_END", description: "Optional event end date filter appended to the event query.", required: false },
    { name: "MUSICBRAINZ_USER_AGENT", description: "Optional meaningful MusicBrainz User-Agent with app and contact information.", required: false },
    { name: "MUSICBRAINZ_API_URL", description: `Optional MusicBrainz API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "MUSICBRAINZ_EVENT_LOCAL_QUERY", description: "Optional local text query applied to events after fetch.", required: false },
    { name: "MUSICBRAINZ_EVENT_LIMIT", description: "Optional maximum event count from 1 to 100. Defaults to 25.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
