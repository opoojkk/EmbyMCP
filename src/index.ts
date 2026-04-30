#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { EmbyApiError, EmbyClient, loadConfigFromEnv } from "./embyClient.js";

const config = loadConfigFromEnv();
const emby = new EmbyClient(config);

const server = new McpServer({
  name: "emby-mcp",
  version: "0.1.0",
});

server.tool(
  "emby_server_info",
  "Get public information about the configured Emby server. This does not require an API key.",
  {},
  async () => {
    const info = await emby.get<unknown>("/System/Info/Public", {}, { auth: false });
    return asJsonContent(info);
  },
);

server.tool(
  "emby_list_users",
  "List Emby users. Use a returned Id as userId for user-scoped item searches.",
  {},
  async () => {
    const users = await emby.get<unknown>("/Users");
    return asJsonContent(users);
  },
);

server.tool(
  "emby_list_libraries",
  "List Emby media libraries/views. If userId is provided, returns that user's visible library views.",
  {
    userId: z.string().optional().describe("Optional Emby user Id for user-scoped library views."),
  },
  async ({ userId }) => {
    const result = userId
      ? await emby.get<unknown>(`/Users/${encodeURIComponent(userId)}/Views`)
      : await emby.get<unknown>("/Library/MediaFolders");

    return asJsonContent(result);
  },
);

server.tool(
  "emby_search_items",
  "Search Emby library items such as movies, series, episodes, albums, artists, or songs.",
  {
    searchTerm: z.string().optional().describe("Text to search for."),
    userId: z.string().optional().describe("Optional Emby user Id for user-scoped library access."),
    includeItemTypes: z
      .string()
      .optional()
      .describe("Comma-separated item types, for example Movie,Series,Episode,MusicAlbum,Audio."),
    genres: z.string().optional().describe("Comma-separated genre filters."),
    parentId: z.string().optional().describe("Optional parent folder/library Id."),
    limit: z.number().int().min(1).max(100).default(20),
    startIndex: z.number().int().min(0).default(0),
  },
  async ({ searchTerm, userId, includeItemTypes, genres, parentId, limit, startIndex }) => {
    const path = userId ? `/Users/${encodeURIComponent(userId)}/Items` : "/Items";
    const result = await emby.get<unknown>(path, {
      SearchTerm: searchTerm,
      IncludeItemTypes: includeItemTypes,
      Genres: genres,
      ParentId: parentId,
      Recursive: true,
      Limit: limit,
      StartIndex: startIndex,
      Fields: "Overview,Genres,DateCreated,PremiereDate,ProductionYear,RunTimeTicks,MediaSources,Path,ProviderIds",
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_search_people",
  "Search Emby people such as actors, directors, writers, artists, or composers.",
  {
    searchTerm: z.string().optional().describe("Text to search for."),
    userId: z.string().optional().describe("Optional Emby user Id for user-scoped access."),
    limit: z.number().int().min(1).max(100).default(20),
    startIndex: z.number().int().min(0).default(0),
  },
  async ({ searchTerm, userId, limit, startIndex }) => {
    const result = await emby.get<unknown>("/Persons", {
      SearchTerm: searchTerm,
      UserId: userId,
      Recursive: true,
      Limit: limit,
      StartIndex: startIndex,
      Fields: "Overview,PrimaryImageAspectRatio",
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_get_person_items",
  "Find library items associated with a person by person name or person Id.",
  {
    userId: z.string().optional().describe("Optional Emby user Id for user-scoped library access."),
    personName: z.string().optional().describe("Person name, for example an actor or director name."),
    personId: z.string().optional().describe("Emby person item Id. If set, takes precedence over personName."),
    includeItemTypes: z
      .string()
      .optional()
      .describe("Comma-separated item types, for example Movie,Series,Episode,MusicAlbum,Audio."),
    limit: z.number().int().min(1).max(100).default(20),
    startIndex: z.number().int().min(0).default(0),
  },
  async ({ userId, personName, personId, includeItemTypes, limit, startIndex }) => {
    if (!personName && !personId) {
      throw new Error("Set either personName or personId.");
    }

    const path = userId ? `/Users/${encodeURIComponent(userId)}/Items` : "/Items";
    const result = await emby.get<unknown>(path, {
      PersonIds: personId,
      Persons: personId ? undefined : personName,
      IncludeItemTypes: includeItemTypes,
      Recursive: true,
      Limit: limit,
      StartIndex: startIndex,
      Fields: "Overview,Genres,DateCreated,PremiereDate,ProductionYear,RunTimeTicks,MediaSources,Path,ProviderIds,People,Studios",
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_get_item",
  "Get full details for one Emby item by item Id.",
  {
    itemId: z.string().describe("Emby item Id."),
    userId: z.string().optional().describe("Optional Emby user Id for user-scoped details."),
  },
  async ({ itemId, userId }) => {
    const encodedItemId = encodeURIComponent(itemId);
    const path = userId
      ? `/Users/${encodeURIComponent(userId)}/Items/${encodedItemId}`
      : `/Items/${encodedItemId}`;

    const result = await emby.get<unknown>(path, {
      Fields: "Overview,Genres,DateCreated,PremiereDate,ProductionYear,RunTimeTicks,MediaSources,Path,ProviderIds,People,Studios",
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_get_playback_info",
  "Get playback sources, streams, subtitles, audio tracks, containers, bitrates, and transcoding hints for an item.",
  {
    itemId: z.string().describe("Emby item Id."),
    userId: z.string().optional().describe("Optional Emby user Id."),
    maxStreamingBitrate: z.number().int().positive().optional().describe("Optional maximum streaming bitrate in bits per second."),
  },
  async ({ itemId, userId, maxStreamingBitrate }) => {
    const result = await emby.get<unknown>(`/Items/${encodeURIComponent(itemId)}/PlaybackInfo`, {
      UserId: userId,
      MaxStreamingBitrate: maxStreamingBitrate,
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_latest_items",
  "Get latest added Emby items for a user.",
  {
    userId: z.string().describe("Emby user Id. Call emby_list_users first if unknown."),
    includeItemTypes: z
      .string()
      .optional()
      .describe("Comma-separated item types, for example Movie,Series,Episode,MusicAlbum,Audio."),
    limit: z.number().int().min(1).max(100).default(20),
  },
  async ({ userId, includeItemTypes, limit }) => {
    const result = await emby.get<unknown>(`/Users/${encodeURIComponent(userId)}/Items/Latest`, {
      IncludeItemTypes: includeItemTypes,
      Limit: limit,
      Fields: "Overview,Genres,DateCreated,PremiereDate,ProductionYear,RunTimeTicks,MediaSources,Path,ProviderIds",
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_get_continue_watching",
  "Get resumable in-progress items for a user.",
  {
    userId: z.string().describe("Emby user Id. Call emby_list_users first if unknown."),
    includeItemTypes: z
      .string()
      .optional()
      .describe("Comma-separated item types, for example Movie,Episode,Video."),
    limit: z.number().int().min(1).max(100).default(20),
    startIndex: z.number().int().min(0).default(0),
  },
  async ({ userId, includeItemTypes, limit, startIndex }) => {
    const result = await emby.get<unknown>(`/Users/${encodeURIComponent(userId)}/Items/Resume`, {
      IncludeItemTypes: includeItemTypes,
      Recursive: true,
      Limit: limit,
      StartIndex: startIndex,
      Fields: "Overview,Genres,DateCreated,PremiereDate,ProductionYear,RunTimeTicks,MediaSources,Path,ProviderIds",
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_get_next_up",
  "Get next-up episodes for a user.",
  {
    userId: z.string().describe("Emby user Id. Call emby_list_users first if unknown."),
    seriesId: z.string().optional().describe("Optional series Id to limit next-up results."),
    limit: z.number().int().min(1).max(100).default(20),
    startIndex: z.number().int().min(0).default(0),
  },
  async ({ userId, seriesId, limit, startIndex }) => {
    const result = await emby.get<unknown>("/Shows/NextUp", {
      UserId: userId,
      SeriesId: seriesId,
      Limit: limit,
      StartIndex: startIndex,
      Fields: "Overview,Genres,DateCreated,PremiereDate,ProductionYear,RunTimeTicks,MediaSources,Path,ProviderIds",
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_get_favorites",
  "Get favorite library items for a user.",
  {
    userId: z.string().describe("Emby user Id. Call emby_list_users first if unknown."),
    includeItemTypes: z
      .string()
      .optional()
      .describe("Comma-separated item types, for example Movie,Series,Episode,MusicAlbum,Audio."),
    limit: z.number().int().min(1).max(100).default(20),
    startIndex: z.number().int().min(0).default(0),
  },
  async ({ userId, includeItemTypes, limit, startIndex }) => {
    const result = await emby.get<unknown>(`/Users/${encodeURIComponent(userId)}/Items`, {
      Filters: "IsFavorite",
      IncludeItemTypes: includeItemTypes,
      Recursive: true,
      Limit: limit,
      StartIndex: startIndex,
      Fields: "Overview,Genres,DateCreated,PremiereDate,ProductionYear,RunTimeTicks,MediaSources,Path,ProviderIds",
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_list_genres",
  "List genres known to the Emby library, optionally scoped to a user, library, or item type.",
  {
    userId: z.string().optional().describe("Optional Emby user Id."),
    parentId: z.string().optional().describe("Optional parent folder/library Id."),
    includeItemTypes: z
      .string()
      .optional()
      .describe("Comma-separated item types, for example Movie,Series,Episode,MusicAlbum,Audio."),
    limit: z.number().int().min(1).max(100).default(100),
    startIndex: z.number().int().min(0).default(0),
  },
  async ({ userId, parentId, includeItemTypes, limit, startIndex }) => {
    const result = await emby.get<unknown>("/Genres", {
      UserId: userId,
      ParentId: parentId,
      IncludeItemTypes: includeItemTypes,
      Recursive: true,
      Limit: limit,
      StartIndex: startIndex,
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_list_tags",
  "List tags known to the Emby library, optionally scoped to a user, library, or item type.",
  {
    userId: z.string().optional().describe("Optional Emby user Id."),
    parentId: z.string().optional().describe("Optional parent folder/library Id."),
    includeItemTypes: z
      .string()
      .optional()
      .describe("Comma-separated item types, for example Movie,Series,Episode,MusicAlbum,Audio."),
    limit: z.number().int().min(1).max(100).default(100),
    startIndex: z.number().int().min(0).default(0),
  },
  async ({ userId, parentId, includeItemTypes, limit, startIndex }) => {
    const result = await emby.get<unknown>("/Items/Tags", {
      UserId: userId,
      ParentId: parentId,
      IncludeItemTypes: includeItemTypes,
      Recursive: true,
      Limit: limit,
      StartIndex: startIndex,
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_get_similar_items",
  "Get items similar to a movie, series, episode, album, artist, or song.",
  {
    itemId: z.string().describe("Emby item Id."),
    userId: z.string().optional().describe("Optional Emby user Id."),
    limit: z.number().int().min(1).max(100).default(20),
  },
  async ({ itemId, userId, limit }) => {
    const result = await emby.get<unknown>(`/Items/${encodeURIComponent(itemId)}/Similar`, {
      UserId: userId,
      Limit: limit,
      Fields: "Overview,Genres,DateCreated,PremiereDate,ProductionYear,RunTimeTicks,MediaSources,Path,ProviderIds",
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_list_sessions",
  "List current Emby sessions, including online devices and active playback sessions.",
  {},
  async () => {
    const result = await emby.get<unknown>("/Sessions");
    return asJsonContent(result);
  },
);

server.tool(
  "emby_get_activity_log",
  "Get recent Emby server activity log entries.",
  {
    limit: z.number().int().min(1).max(100).default(50),
    startIndex: z.number().int().min(0).default(0),
    minDate: z.string().optional().describe("Optional ISO date/time lower bound."),
    hasUserId: z.boolean().optional().describe("Optional filter for entries associated with a user."),
  },
  async ({ limit, startIndex, minDate, hasUserId }) => {
    const result = await emby.get<unknown>("/System/ActivityLog/Entries", {
      Limit: limit,
      StartIndex: startIndex,
      MinDate: minDate,
      HasUserId: hasUserId,
    });

    return asJsonContent(result);
  },
);

server.tool(
  "emby_get_system_info",
  "Get authenticated Emby system information, including server version and configured capabilities.",
  {},
  async () => {
    const info = await emby.get<unknown>("/System/Info");
    return asJsonContent(info);
  },
);

server.tool(
  "emby_mark_played",
  "Write operation: mark an item as played for a user.",
  {
    userId: z.string().describe("Emby user Id."),
    itemId: z.string().describe("Emby item Id."),
    datePlayed: z.string().optional().describe("Optional ISO date/time to use as the played date."),
  },
  async ({ userId, itemId, datePlayed }) => {
    const result = await emby.post<unknown>(
      `/Users/${encodeURIComponent(userId)}/PlayedItems/${encodeURIComponent(itemId)}`,
      {
        DatePlayed: datePlayed,
      },
    );

    return asJsonContent(result);
  },
);

server.tool(
  "emby_mark_unplayed",
  "Write operation: mark an item as unplayed for a user.",
  {
    userId: z.string().describe("Emby user Id."),
    itemId: z.string().describe("Emby item Id."),
  },
  async ({ userId, itemId }) => {
    const result = await emby.delete<unknown>(
      `/Users/${encodeURIComponent(userId)}/PlayedItems/${encodeURIComponent(itemId)}`,
    );

    return asJsonContent(result);
  },
);

server.tool(
  "emby_set_favorite",
  "Write operation: mark an item as favorite for a user.",
  {
    userId: z.string().describe("Emby user Id."),
    itemId: z.string().describe("Emby item Id."),
  },
  async ({ userId, itemId }) => {
    const result = await emby.post<unknown>(
      `/Users/${encodeURIComponent(userId)}/FavoriteItems/${encodeURIComponent(itemId)}`,
    );

    return asJsonContent(result);
  },
);

server.tool(
  "emby_unset_favorite",
  "Write operation: remove an item from a user's favorites.",
  {
    userId: z.string().describe("Emby user Id."),
    itemId: z.string().describe("Emby item Id."),
  },
  async ({ userId, itemId }) => {
    const result = await emby.delete<unknown>(
      `/Users/${encodeURIComponent(userId)}/FavoriteItems/${encodeURIComponent(itemId)}`,
    );

    return asJsonContent(result);
  },
);

server.tool(
  "emby_refresh_item",
  "Write operation: refresh metadata and/or images for an item.",
  {
    itemId: z.string().describe("Emby item Id."),
    recursive: z.boolean().default(false).describe("Whether to refresh child items recursively."),
    metadataRefreshMode: z
      .enum(["Default", "FullRefresh", "ValidationOnly"])
      .default("Default")
      .describe("Metadata refresh mode."),
    imageRefreshMode: z
      .enum(["Default", "FullRefresh", "ValidationOnly"])
      .default("Default")
      .describe("Image refresh mode."),
    replaceAllMetadata: z.boolean().default(false),
    replaceAllImages: z.boolean().default(false),
  },
  async ({ itemId, recursive, metadataRefreshMode, imageRefreshMode, replaceAllMetadata, replaceAllImages }) => {
    const result = await emby.post<unknown>(`/Items/${encodeURIComponent(itemId)}/Refresh`, {
      Recursive: recursive,
      MetadataRefreshMode: metadataRefreshMode,
      ImageRefreshMode: imageRefreshMode,
      ReplaceAllMetadata: replaceAllMetadata,
      ReplaceAllImages: replaceAllImages,
    });

    return asJsonContent(result);
  },
);

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

function asJsonContent(data: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

main().catch((error: unknown) => {
  const message =
    error instanceof EmbyApiError
      ? `${error.message}\n${error.responseText}`
      : error instanceof Error
        ? error.stack || error.message
        : String(error);

  console.error(message);
  process.exit(1);
});
