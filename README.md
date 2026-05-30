# animus-subject-musicbrainz-events

Animus subject backend for MusicBrainz event search results.

The plugin queries the MusicBrainz event search API, maps event records into Animus subjects, and supports local filtering by status, assignee, labels, and update time.

## Configuration

All settings are optional.

| Environment variable | Description |
| --- | --- |
| `MUSICBRAINZ_EVENT_QUERY` | MusicBrainz Lucene event query. Defaults to `event:"Dominique A at Le Lieu Unique"`. |
| `MUSICBRAINZ_EVENT_TYPE` | MusicBrainz event type filter appended to the query, such as `Concert`. |
| `MUSICBRAINZ_EVENT_ARTIST` | Artist name filter appended to the query. |
| `MUSICBRAINZ_EVENT_PLACE` | Place name filter appended to the query. |
| `MUSICBRAINZ_EVENT_AREA` | Area name filter appended to the query. |
| `MUSICBRAINZ_EVENT_BEGIN` | Event begin date filter appended to the query. |
| `MUSICBRAINZ_EVENT_END` | Event end date filter appended to the query. |
| `MUSICBRAINZ_USER_AGENT` | Meaningful MusicBrainz User-Agent with app and contact information. |
| `MUSICBRAINZ_API_URL` | API base URL. Defaults to `https://musicbrainz.org/ws/2`. |
| `MUSICBRAINZ_EVENT_LOCAL_QUERY` | Local text query applied after fetch. |
| `MUSICBRAINZ_EVENT_LIMIT` | Maximum events to return, 1-100. Defaults to `25`. |

## Development

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run manifest
```

## Install

```bash
animus plugin install launchapp-dev/animus-subject-musicbrainz-events
```
