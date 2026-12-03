# 云室粒子轨迹实验台

两种工作模式：

- **云室探迹**：原有粒子源 / 磁场 / 成像 / 事件筛选流程。
- **衰变重建**：合成一场可见母轨突然消失的衰变，逐条拟合弧段、判定共同顶点、做动量与能量闭合，并扫描不成像产物的候选质量。

```sh
npm ci
npm run dev          # 打开后切换到“衰变重建”
npm run typecheck
npm run build
```

```sh
docker compose up --build
```

Docker 启动后打开 http://127.0.0.1:8020 。
