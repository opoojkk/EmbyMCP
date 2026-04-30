# EmbyMCP

一个通过 Emby HTTP API 查询局域网 Emby 服务的 MCP server。

默认 Emby 地址：

```text
http://192.168.2.231:8096
```

## 认证参数

推荐使用 Emby API Key：

```powershell
$env:EMBY_URL="http://192.168.2.231:8096"
$env:EMBY_API_KEY="你的 Emby API Key"
npm start
```

也可以使用用户名和密码，MCP server 会启动后在第一次需要认证的请求中自动调用 Emby 登录接口换取 token：

```powershell
$env:EMBY_URL="http://192.168.2.231:8096"
$env:EMBY_USERNAME="你的 Emby 用户名"
$env:EMBY_PASSWORD="你的 Emby 密码"
npm start
```

如果同时配置了 `EMBY_API_KEY` 和用户名密码，会优先使用 `EMBY_API_KEY`。

## 安装和构建

```bash
npm install
npm run build
```

## MCP 客户端配置示例

把路径替换成你本机实际路径。

使用 API Key：

```json
{
  "mcpServers": {
    "emby": {
      "command": "node",
      "args": ["D:/Projects/EmbyMCP/dist/index.js"],
      "env": {
        "EMBY_URL": "http://192.168.2.231:8096",
        "EMBY_API_KEY": "你的 Emby API Key"
      }
    }
  }
}
```

使用用户名密码：

```json
{
  "mcpServers": {
    "emby": {
      "command": "node",
      "args": ["D:/Projects/EmbyMCP/dist/index.js"],
      "env": {
        "EMBY_URL": "http://192.168.2.231:8096",
        "EMBY_USERNAME": "你的 Emby 用户名",
        "EMBY_PASSWORD": "你的 Emby 密码"
      }
    }
  }
}
```

## Tools

- `emby_server_info`: 获取 Emby 服务器公开信息，不需要认证。
- `emby_get_system_info`: 获取需要认证的 Emby 系统信息。
- `emby_list_users`: 列出 Emby 用户。
- `emby_list_libraries`: 列出媒体库；传入 `userId` 时列出该用户可见的媒体库视图。
- `emby_search_items`: 搜索电影、剧集、单集、音乐等媒体。
- `emby_search_people`: 搜索演员、导演、编剧、艺术家等人物。
- `emby_get_person_items`: 根据人物名称或人物 Id 查询相关作品。
- `emby_get_item`: 获取指定媒体条目详情。
- `emby_get_playback_info`: 获取媒体播放源、音轨、字幕、码率、容器和转码相关信息。
- `emby_latest_items`: 获取指定用户最近添加的媒体。
- `emby_get_continue_watching`: 获取指定用户继续观看/未看完的媒体。
- `emby_get_next_up`: 获取指定用户剧集下一集。
- `emby_get_favorites`: 获取指定用户收藏的媒体。
- `emby_list_genres`: 列出类型，可按用户、媒体库、媒体类型过滤。
- `emby_list_tags`: 列出标签，可按用户、媒体库、媒体类型过滤。
- `emby_get_similar_items`: 获取与指定媒体相似的内容。
- `emby_list_sessions`: 列出当前在线设备和播放会话。
- `emby_get_activity_log`: 获取服务器活动日志。
- `emby_mark_played`: 写操作，将媒体标记为已播放。
- `emby_mark_unplayed`: 写操作，将媒体标记为未播放。
- `emby_set_favorite`: 写操作，将媒体加入收藏。
- `emby_unset_favorite`: 写操作，将媒体移出收藏。
- `emby_refresh_item`: 写操作，刷新指定媒体的元数据或图片。

有些 Emby 查询在用户维度下结果更完整，建议先调用 `emby_list_users` 拿到 `userId`，再传给搜索或详情工具。
会修改 Emby 状态的工具已在描述中标注“写操作”，调用前建议确认目标 `userId` 和 `itemId`。

## 如何添加 tool 参数

在 `src/index.ts` 的 `server.tool(...)` 第三个参数里添加 zod schema 字段，例如：

```ts
{
  limit: z.number().int().min(1).max(100).default(20),
  searchTerm: z.string().optional()
}
```

然后在第四个参数的回调里解构使用：

```ts
async ({ searchTerm, limit }) => {
  // use searchTerm and limit
}
```
