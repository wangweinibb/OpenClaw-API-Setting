# OpenClaw API Setting

OpenClaw API模型配置管理系统 - 管理和测试AI模型供应商，自动配置OpenClaw默认模型。

## 功能特性

- 供应商管理（增删改查）
- 模型管理（增删改查）
- 模型连接测试
- 自动检测模型类型（文本/视觉/嵌入/音频）
- 一键设置OpenClaw默认模型
- 批量测试模型
- 模型筛选和排序

## 安装

### 1. 安装Node.js

确保已安装 Node.js（建议 v16 以上）

### 2. 安装依赖

```bash
npm install
```

## 启动服务

### Windows

```bash
# 方式一：双击运行
start.bat

# 方式二：命令行
npm start
```

### Linux / macOS

```bash
# 给予启动脚本执行权限（首次）
chmod +x start.sh

# 启动服务
./start.sh

# 或直接运行
npm start
```

如果没有 `start.sh`，可以创建：

```bash
#!/bin/bash
cd "$(dirname "$0")"
echo "Starting OpenClaw API Setting..."
node backend/server.js
```

### 3. 访问系统

打开浏览器访问：http://localhost:3000

## 使用说明

### 添加供应商

1. 点击右上角「添加供应商」
2. 填写供应商名称、Base URL和API Key
3. 保存

### 添加模型

1. 点击右上角「添加模型」
2. 选择所属供应商（Base URL和API Key会自动填充）
3. 填写模型显示名称和模型ID
4. 系统会自动测试模型可用性
5. 保存

### 设置默认模型

1. 在模型列表中找到要设置的模型
2. 点击「设为openclaw默认」
3. 系统会自动更新 `openclaw.json` 配置文件

### 配置文件

- **Windows**: `C:\Users\用户名\.openclaw\openclaw.json`
- **Linux**: `~/.openclaw/openclaw.json`
- **macOS**: `~/.openclaw/openclaw.json`

可在系统设置中修改路径。

## 技术栈

- 后端：Express + SQLite
- 前端：原生HTML/CSS/JavaScript
- HTTP客户端：Axios

## 项目结构

```
openclaw-api-setting/
├── backend/
│   ├── server.js          # Express服务器
│   ├── database.js        # 数据库初始化
│   └── routes/
│       └── api.js         # API路由
├── frontend/
│   ├── index.html         # 前端页面
│   └── favicon.svg        # 网站图标
├── data/                  # 数据库目录
├── package.json
├── start.bat             # Windows启动脚本
├── start.sh              # Linux/macOS启动脚本
└── README.md
```

## 预置模型

本项目预置了 iflow 供应商的两个模型：

| 模型名称 | 模型ID | 说明 |
|---------|--------|------|
| Qwen3-Max | qwen3-max | 通识大模型 |
| iflow-rome-30ba3b | iflow-rome-30ba3b | 代码专用模型 |

## 注意事项

- 请勿将包含真实API Key的数据库提交到GitHub
- 首次使用请修改供应商的API Key为您的真实密钥
- 模型测试可能需要几秒钟时间，请耐心等待

## License

MIT
