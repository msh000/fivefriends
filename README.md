# 五人升级 · 找朋友

一款用浏览器就能玩的五人五副牌拖拉机游戏。可以和四名电脑玩家单人练牌，也可以自己在 NAS 上开服，邀请朋友用手机或电脑进入同一张牌桌。

## 怎么玩

五副牌共 270 张，每人摸 53 张，另留 5 张底牌。摸牌和出牌均按逆时针进行。亮主确定主花色后，庄家埋底，指定一门副牌找朋友。其他四人中，谁先打出这门花色的 A，谁就成为庄家的朋友；打 A 时，认友牌改为 K。庄家和朋友对抗其余三家，闲家合计拿到 240 分即可换庄。

- **牌型与甩牌**支持对子、三条、四条、五条和拖拉机。一手牌有多种拆法时，可以选用推荐方案或自定义分块。例如，`AAAKK` 可以拆成 `AAA + KK`，也可以拆成 `A + AAKK`。
- **单人练牌**支持加速、指定主牌和自动记牌。电脑根据已出的牌推断各家缺门和牌型，再决定是否认朋友、给队友上手或用主牌枪毙。决策在本地运行，无需大模型 API。
- **好友房间**提供房间大厅、观战、托管和聊天室。玩家可以在桌上发送文字或 GIF，也可以回看上一轮出牌。
- **手机牌桌**支持触屏选牌，关怀模式可放大牌面数字和花色。

## 用 Docker 开服

在含有 `Dockerfile` 的仓库根目录创建 `.env`，将下面的占位文字换成自己的入场密码，并把 `.env` 加入 `.gitignore`。

```dotenv
TABLE_PASSWORD=请替换为自己的入场密码
```

构建镜像并启动服务。镜像使用仓库内已构建的网页资源，运行数据保存在 Docker 数据卷中。

```sh
docker build -t five-friends:local .
docker run -d --name five-friends --restart unless-stopped \
  --env-file .env -p 18787:8787 \
  -v five-friends-data:/data five-friends:local
```

在宿主机执行 `curl http://127.0.0.1:18787/healthz`，返回 `ok` 表示服务已启动。手机访问时，使用 HTTPS 域名，将反向代理的上游指向 NAS 的 `18787` 端口。网页和 `/api/table` 均需转发到同一服务，以便浏览器携带入场凭据。

### Unraid 部署

将源码放到 `/mnt/user/appdata/five-friends`，保留 `.dockerignore` 和 `drizzle/`。如使用其他目录，请同步调整 `compose.yaml` 的构建路径和数据卷路径。要复用上面的 `.env`，将所用 Compose 文件中 `environment` 下的密码配置改为以下一行。

```yaml
TABLE_PASSWORD: "${TABLE_PASSWORD:?请在 .env 中设置入场密码}"
```

在该目录执行 `docker compose up -d --build`。反向代理和直接使用证书的配置见[部署说明](./使用说明.txt)。

## 开发与测试

使用 Node.js 24。修改前端或浏览器端共用的游戏逻辑后，重新构建 `public/app.js`，再构建 Docker 镜像。

```sh
npm ci
npx esbuild app/start.jsx --bundle --minify --jsx=automatic \
  --define:process.env.NODE_ENV='"production"' --outfile=public/app.js
node --test game/*.test.mjs
```

| 位置 | 内容 |
| --- | --- |
| [app/](./app/) | React 牌桌、大厅和交互界面 |
| [game/](./game/) | 出牌与跟牌规则、电脑策略、牌局状态和测试 |
| [public/](./public/) | 已构建的前端、样式和图片资源 |
| [server.mjs](./server.mjs) | 自托管服务入口 |
| [table-api.mjs](./table-api.mjs) | 牌桌接口 |
| [drizzle/](./drizzle/) | SQLite 数据库迁移脚本 |
