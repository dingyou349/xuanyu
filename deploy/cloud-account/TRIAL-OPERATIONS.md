# 云端免登录试用维护

启动或重建试用服务时，在当前生产 API 使用的完整 Compose 文件列表中保留 `compose.trial.yaml`。先从现有容器核对文件列表及顺序。

```sh
docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' horosa-cloud-api-1
```

首次启用时补入试用配置，保留已经启用的邮箱、OAuth 和后台配置。用完整文件列表运行 `docker compose`，并以 `up -d --no-deps api` 重建 API。轮换 Cloudflare 验证密钥时，运行 `python3 /opt/horosa/enter-trial-secret.py`，在隐藏提示中输入新值，再按同一文件列表重建。脚本保留已存在且有效的 `trial-hmac`，使设备和网络用量继续对应之前的计数。

`ai_trial_usage` 随账号一起备份和恢复，恢复时间以备份为准。异地副本配置见 [备份与恢复](BACKUP.md)。试用额度为设备和网络各最多 5 次、全站累计 500 次，试用也计入现有全站每日额度。全站额度限制总调用量，单次预留涵盖取消和上游失败。
