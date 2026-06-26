# 短信验证码接收服务平台

本项目是一个合规受控的短信验证码接收平台，适用于企业自有业务测试、客户授权号码验证码接收、内部测试环境验证等合法场景。禁止用于绕过第三方平台风控、批量注册账号、刷号、欺诈、垃圾营销或任何违反第三方服务条款的用途。

## 项目结构

```text
backend/        NestJS + Prisma + MySQL + Redis
frontend/       Vue 3 + Vite + TypeScript + Element Plus
deploy/nginx/   前端静态站点与 API 反向代理配置
docker-compose.yml
.env.example
```

## 核心能力

- 客户通过 `/access/:linkId` 输入激活码登录。
- 激活码支持有效期、状态、使用次数、服务白名单、手机号额度、短信额度。
- 手机号申请走 `SmsProviderAdapter`，默认实现为 `ExampleProviderAdapter`，真实供应商只需替换适配器。
- 支持轮询第三方 API 与 webhook 回调接收短信。
- 内置验证码提取函数，优先提取靠近 `code`、`verification`、`otp`、`验证码` 等关键词的 4-8 位数字。
- 管理后台支持激活码、订单、日志与统计。
- 内置 IP 限流、激活码限流、手机号申请限流、管理员登录错误锁定、审计日志和安全日志。

## 环境变量

复制环境变量模板：

```bash
cp .env.example .env
```

关键配置：

- `DATABASE_URL`：MySQL 连接地址。
- `REDIS_URL`：Redis 连接地址，用于限流。
- `JWT_SECRET`：JWT 密钥，生产环境必须替换为高强度随机值。
- `SMS_PROVIDER_BASE_URL`、`SMS_PROVIDER_API_KEY`、`SMS_PROVIDER_SECRET`：第三方短信平台配置。
- `ADMIN_USERNAME`、`ADMIN_PASSWORD`：初始化管理员账号。

## 本地启动

需要 Node.js 20+、MySQL、Redis。

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npm run seed
npm run dev
```

另开终端启动前端：

```bash
cd frontend
npm install
npm run dev
```

访问：

- 客户端：`http://localhost:5173/dashboard`
- 管理后台：`http://localhost:5173/admin/login`
- API 文档：`http://localhost:3000/api/docs`

## Docker 启动

```bash
cp .env.example .env
docker compose up --build
```

访问：

- 前端：`http://localhost:8080`
- 后端：`http://localhost:3000/api`

初始化管理员：

```bash
docker compose exec backend npm run seed
```

## HeroSMS 第三方 API 配置

后端通过 `SmsProviderAdapter` 解耦供应商逻辑：

```ts
interface SmsProviderAdapter {
  getPhoneNumber(params): Promise<GetPhoneNumberResult>
  getSms(orderId): Promise<GetSmsResult>
  releaseNumber(orderId): Promise<void>
}
```

当前已内置 `HeroSmsProviderAdapter`，使用 HeroSMS 的 SMS-Activate 兼容 API。

`.env` 示例：

```env
SMS_PROVIDER_NAME=hero
SMS_PROVIDER_BASE_URL=https://hero-sms.com/stubs/handler_api.php
SMS_PROVIDER_API_KEY=你的 HeroSMS API Key
SMS_PROVIDER_SECRET=你的 webhook secret
SMS_PROVIDER_COUNTRY=31
SMS_PROVIDER_OPERATOR=
SMS_PROVIDER_MAX_PRICE=0.13
DELIVERY_API_KEY=replace-with-long-random-delivery-key
DELIVERY_DEFAULT_ACCESS_LINK_ID=abc123
DELIVERY_DEFAULT_SERVICE=tg
DELIVERY_DEFAULT_EXPIRED_HOURS=24
DELIVERY_DEFAULT_MAX_USAGE_COUNT=3
DELIVERY_DEFAULT_MAX_PHONE_COUNT=1
DELIVERY_DEFAULT_MAX_SMS_COUNT=1
DELIVERY_MAX_BATCH_SIZE=20
PUBLIC_CLIENT_URL=http://localhost:5173/dashboard
VITE_CLIENT_DEFAULT_LINK_ID=abc123
VITE_CLIENT_DEFAULT_SERVICE=tg
VITE_CLIENT_PROJECT_NAME=OPENAI
```

说明：

- `SMS_PROVIDER_API_KEY`：HeroSMS 后台申请的 API key。
- `SMS_PROVIDER_COUNTRY`：客户端默认国家 ID，不展示给用户，可通过 HeroSMS 的 `getCountries` 查询。
- `SMS_PROVIDER_OPERATOR`：可选运营商，多个用英文逗号分隔。
- `SMS_PROVIDER_MAX_PRICE`：客户端默认最高价格限制，不展示给用户。
- `VITE_CLIENT_DEFAULT_LINK_ID`：客户端 CDK 登录使用的访问链接 ID。
- `VITE_CLIENT_DEFAULT_SERVICE`：客户端隐藏服务代码，必须和 CDK 允许服务一致。
- `VITE_CLIENT_PROJECT_NAME`：客户端页面展示的项目名称。
- CDK 的 `allowedServices` 应填写 HeroSMS 服务代码，例如 `tg`，客户端会隐藏提交该服务代码给后端。

## 外部平台普通 API 卡券自动发货

外部平台支付成功后调用本接口生成 CDK。接口只发 CDK，不提前申请 HeroSMS 手机号。

```bash
curl -X POST http://localhost:3000/api/delivery/card \
  -H 'Content-Type: application/json' \
  -H 'X-Delivery-Api-Key: replace-with-long-random-delivery-key' \
  -d '{"orderNo":"TEST-001","serviceName":"tg","quantity":1}'
```

返回兼容普通 API 卡券读取规则：

```json
{
  "data": "CDK:SMS-XXXX-XXXX-XXXX\n使用地址:http://localhost:5173/dashboard\n有效期:2026-06-27 12:00:00",
  "content": "CDK:SMS-XXXX-XXXX-XXXX\n使用地址:http://localhost:5173/dashboard\n有效期:2026-06-27 12:00:00",
  "card": "SMS-XXXX-XXXX-XXXX",
  "success": true,
  "orderNo": "TEST-001",
  "idempotent": false
}
```

同一个 `orderNo` 重复调用会返回同一个 CDK，并设置 `idempotent=true`。

已接入的 HeroSMS 动作：

- `getNumberV2`：申请号码。
- `getStatusV2` / `getStatus`：轮询短信状态。
- `setStatus` with `status=8`：释放/取消号码。

## 单独验证第三方接码接口

后端提供了仅管理员可用的 Provider 测试接口，用于不经过激活码、不创建平台订单，直接验证第三方获取号码、查询短信、释放号码。

先登录管理员获取 token：

```bash
curl -s -X POST http://localhost:3000/api/admin/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"12345678"}'
```

申请号码：

```bash
curl -s -X POST http://localhost:3000/api/admin/provider-test/phone/request \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer <你的管理员token>' \
  -d '{
    "serviceName": "tg",
    "country": 0,
    "operator": "",
    "maxPrice": 0
  }'
```

返回里的 `providerOrderId` 就是 HeroSMS activation id。

查询短信：

```bash
curl -s http://localhost:3000/api/admin/provider-test/orders/<providerOrderId>/sms \
  -H 'Authorization: Bearer <你的管理员token>'
```

释放号码：

```bash
curl -s -X POST http://localhost:3000/api/admin/provider-test/orders/<providerOrderId>/release \
  -H 'Authorization: Bearer <你的管理员token>'
```

这些测试调用会写入管理员操作日志和第三方请求日志，便于排查真实供应商返回。

## 合规与安全

- 单 IP 每分钟最多 30 次请求。
- 激活码登录与管理员登录单独限流。
- 单个激活码每分钟最多获取 1 个手机号。
- 激活码超出手机号或短信额度后自动锁定。
- 管理员密码使用 bcrypt 加密，连续 5 次错误临时锁定。
- 所有敏感配置均来自 `.env`。
- Prisma 参数化查询防 SQL 注入。
- Helmet、CORS、参数白名单校验降低 XSS 与非法参数风险。
- 安全日志、第三方请求日志、管理员操作日志可在后台查看。

## 常见问题

1. Prisma 连接失败：确认 `DATABASE_URL` 指向可用 MySQL，Docker 环境中主机名应为 `mysql`。
2. Redis 连接失败：确认 `REDIS_URL` 正确，Docker 环境中为 `redis://redis:6379`。
3. 收不到短信：检查第三方供应商配置、订单状态、webhook 签名和 provider 请求日志。
4. 管理员登录失败：执行 `npm run seed` 或 `docker compose exec backend npm run seed` 重置初始化账号。

## 后续扩展建议

- 增加管理员二次验证、IP 白名单和细粒度 RBAC。
- 增加服务类型字典、供应商多租户配置和供应商熔断切换。
- 使用 WebSocket 或 SSE 实时推送验证码。
- 将审计日志接入 SIEM 或对象存储归档。
- 增加订单申诉、客户授权材料上传和管理员审核流。
