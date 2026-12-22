# 玄语云盘 · 本地 NAS（RustFS + Tailscale）部署指南

本目录提供将本地 NAS 接入玄语「我的云典」云盘服务的标准编排模板与网络隔离指引。
整体采用 **「线上 VPS `xuanyu-cloud` 流式代理 + Tailscale 加密私网 + NAS RustFS S3」** 架构：

- 对用户端完全透明：仍通过 `api.xuanyu.app/api/v2/cloud-drive/*` 访问，不暴露家庭宽带 IP 或 NAS 域名；
- 协议完全标准：采用标准 AWS S3 v4（Path-Style），未来可随时在玄语管理台新增 Cloudflare R2 / 阿里云 OSS / 腾讯 COS 节点并一键切换写入主节点；
- 阅读体验不受家庭网络抖动影响：`TXT / MD / EPUB` 上传时预解析章节入库 PostgreSQL，翻章与 AI「引典籍」检索毫秒直出，NAS 临时维护期间文字典籍依然可读。

---

## 1. 在本地 NAS 上启动 RustFS

1. 在 NAS 的冗余卷（RAID / ZFS / Btrfs）上创建目录（如 `/volume1/docker/xuanyu-nas-storage`），将本目录的 `docker-compose.yaml` 与 `.env.example` 复制过去。
2. 复制 `.env.example` 为 `.env`，设置：
   - `RUSTFS_ROOT_USER` / `RUSTFS_ROOT_PASSWORD`（高强度随机字符串）；
   - `RUSTFS_DATA_DIR` 指向冗余数据盘目录，并确认目录属主与 `RUSTFS_UID:RUSTFS_GID` 一致；
   - `NAS_TAILSCALE_IP` 设为 NAS 的 Tailscale IPv4（例如 `100.100.10.20`，安装完 Tailscale 后获取）；
   - `NAS_CONSOLE_BIND_IP` 设为 NAS 局域网 IP（例如 `192.168.1.50`）。
3. 启动容器并检查健康状态：
   ```bash
   mkdir -p data logs
   docker compose up -d
   docker compose ps
   ```
4. 浏览器访问 `http://<NAS_CONSOLE_BIND_IP>:9001`，用 Root 账号登录 RustFS 控制台：
   - 新建私有存储桶：`xuanyu-cloud-drive`（禁止公开读）；
   - 创建**最小权限业务凭据（Access Key / Secret Key）**，策略仅授予该桶的 `s3:HeadBucket`、`s3:ListBucket`、`s3:GetObject`、`s3:PutObject`、`s3:DeleteObject`。

---

## 2. 使用 Tailscale 打通 VPS 与本地 NAS

1. **NAS 与线上 VPS 均安装 Tailscale 并加入同一 Tailnet**，分别在管理后台打上标签：
   - 线上 VPS：`tag:xuanyu-vps`
   - 本地 NAS：`tag:xuanyu-nas`
2. **VPS 低内存调优**（适用于空闲内存 < 1 GB 的轻量 VPS）：
   创建 `/etc/systemd/system/tailscaled.service.d/mem.conf`：
   ```ini
   [Service]
   Environment="GOMEMLIMIT=48MiB"
   MemoryMax=80M
   ```
   然后重载并重启：
   ```bash
   sudo systemctl daemon-reload
   sudo systemctl restart tailscaled
   ```
3. **优先直连检查**：在 VPS 防火墙允许 UDP `41641` 入站（Tailscale 直连协商端口），随后在 VPS 执行：
   ```bash
   tailscale ping <NAS_TAILSCALE_IP>
   tailscale status
   ```
   若输出显示 `direct`（直连而非 `relay`），说明家庭宽带 CGNAT 与公网 VPS 已打通 P2P WireGuard 直线隧道。
4. **配置 Tailscale ACL 最小权限隔离**（在 Tailscale 控制台 Access Controls 中配置）：
   ```json
   {
     "tagOwners": {
       "tag:xuanyu-vps": ["autogroup:admin"],
       "tag:xuanyu-nas": ["autogroup:admin"]
     },
     "acls": [
       {
         "action": "accept",
         "src": ["tag:xuanyu-vps"],
         "dst": ["tag:xuanyu-nas:9000"]
       },
       {
         "action": "accept",
         "src": ["autogroup:admin"],
         "dst": ["tag:xuanyu-nas:9000,9001", "tag:xuanyu-vps:22"]
       }
     ]
   }
   ```
   这样 VPS 仅能访问 NAS 的 `:9000` 对象存储端口，无法接触 NAS 管理界面、SSH 或家庭局域网其他设备。

---

## 3. 在玄语管理台完成接入与上线

1. 确保 PostgreSQL 已按运维规范应用增量迁移 `backend/cloud-go/migrations/console/024_cloud_drive_storage_and_chapters.sql`；
2. 打开玄语管理台（`xuanyu-admin`）→ **通信与运维** → **云盘存储**；
3. 点击 **「新增存储节点」**：
   - 节点名称：`本地 NAS · RustFS`
   - 存储协议：`s3`
   - 网络模式：`tailscale`（允许 `100.64.0.0/10` / `fd7a:115c:a1e0::/48` 私网 HTTP，底层已由 WireGuard 端到端加密）
   - 端点地址：`http://<NAS_TAILSCALE_IP>:9000`
   - 存储桶名：`xuanyu-cloud-drive`
   - 区域：`us-east-1`
   - 路径风格：`开启 (Path-Style)`
   - 填入第 1 步创建的最小权限 `Access Key` 与 `Secret Key`（保存时将经服务端 AES-256-GCM 密钥环加密入库）；
   - 设置节点容量硬上限（例如预留 NAS 可用空间的 70%，防止写爆磁盘）。
4. 在节点卡片上点击 **「测试连通与读写」**，确认通过并查看往返延迟（ms）；
5. 点击 **「设为活跃写入节点」**，即正式接管新上传典籍；
6. 若需重启或维护家庭 NAS，可在「云盘存储」页一键开启 **「只读维护模式」**，暂停新上传同时保留已上传文字典籍的阅读与 AI 检索。

---

## 4. 本地冗余与离线冷备建议

- 在 NAS 系统（群晖 DSM / 飞牛 fnOS / TrueNAS / 威联通）中为 `RUSTFS_DATA_DIR` 所在共享目录开启**每日定时只读快照**（建议保留 14–30 天），可防误删或异常覆盖；
- 建议每月/每季通过外接移动硬盘对 `RUSTFS_DATA_DIR` 做一次离线冷盘归档；
- 若希望元数据库也多一份本地留底，可利用同一条 Tailscale 私网定期将 VPS `/opt/horosa/backups/` 下的 PostgreSQL 备份单向拉取到 NAS 独立目录。
