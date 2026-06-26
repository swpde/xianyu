# 本地运行与操作地址说明

本文档整理本项目本地开发时常用的网页地址、接口地址和基本操作流程。

## 1. 启动服务

需要开两个终端。

后端：

```bash
cd /home/swp/Documents/xianyu/backend
npm run dev
```

前端：

```bash
cd /home/swp/Documents/xianyu/frontend
npm run dev
```

启动成功后：

- 后端 API 服务：http://localhost:3000/api
- 前端网页：http://localhost:5173

注意：`http://localhost:3000/` 是后端根路径，没有页面，返回 `Cannot GET /` 是正常的。

## 2. 网页地址

后台登录页：

```text
http://localhost:5173/admin/login
```

后台首页：

```text
http://localhost:5173/admin/dashboard
```

激活码管理：

```text
http://localhost:5173/admin/activation-codes
```

订单管理：

```text
http://localhost:5173/admin/orders
```

日志管理：

```text
http://localhost:5173/admin/logs
```

第三方 API 测试界面：

```text
http://localhost:5173/admin/api
```

客户端入口：

```text
http://localhost:5173/dashboard
```

旧版激活码链接仍保留，但现在不作为主入口：

```text
http://localhost:5173/access/abc123
```

客户端面板说明：

- 用户直接打开 `/dashboard`。
- 在页面输入 CDK，点击“校验”或直接点击“分配号码”。
- 页面不会展示国家、价格、服务范围、剩余手机号、剩余短信等后台配置。
- 分配号码时，前端只提交隐藏的服务代码，后端按 `.env` 中的 HeroSMS 国家、运营商、最高价格配置调用第三方 API。
- 后端定时轮询等待中的订单，收到短信后页面会自动刷新显示验证码。

## 3. API 文档地址

Swagger API 文档：

```text
http://localhost:3000/api/docs
```

你说的“API 界面”就是这个地址。

如果打开 `http://localhost:3000/` 出现：

```json
{"statusCode":404,"path":"/","error":{"message":"Cannot GET /"}}
```

说明你打开的是后端根路径，不是 API 文档。请打开：

```text
http://localhost:3000/api/docs
```

## 4. 后台账号

当前本地默认后台账号：

```text
用户名：admin
密码：12345678
```

这个密码来自 `.env`：

```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=12345678
```

如果修改了管理员密码，需要重新执行：

```bash
cd /home/swp/Documents/xianyu/backend
npm run seed
```

## 5. HeroSMS 配置

`.env` 中第三方短信平台配置：

```env
SMS_PROVIDER_NAME=hero
SMS_PROVIDER_BASE_URL=https://hero-sms.com/stubs/handler_api.php
SMS_PROVIDER_API_KEY=你的HeroSMS_API_KEY
SMS_PROVIDER_COUNTRY=31
SMS_PROVIDER_OPERATOR=
SMS_PROVIDER_MAX_PRICE=0.13
VITE_CLIENT_DEFAULT_LINK_ID=abc123
VITE_CLIENT_DEFAULT_SERVICE=tg
VITE_CLIENT_PROJECT_NAME=OPENAI
```

必须把：

```env
SMS_PROVIDER_API_KEY=replace-me
```

改成真实 HeroSMS API Key。

说明：

- `SMS_PROVIDER_COUNTRY`：客户端分配号码时默认使用的国家 ID，不展示给用户。
- `SMS_PROVIDER_OPERATOR`：默认运营商，可留空。
- `SMS_PROVIDER_MAX_PRICE`：客户端分配号码时默认使用的最高价格限制，不展示给用户。
- `VITE_CLIENT_DEFAULT_LINK_ID`：客户端 CDK 登录使用的访问链接 ID，默认 `abc123`。
- `VITE_CLIENT_DEFAULT_SERVICE`：客户端隐藏服务代码，默认 `tg`。
- `VITE_CLIENT_PROJECT_NAME`：客户端页面展示的项目名称，例如 `OPENAI`。

## 6. 后台创建 CDK

打开：

```text
http://localhost:5173/admin/activation-codes
```

点击新建，建议填写：

- 访问链接 ID：`abc123`
- 服务类型：必须包含 `.env` 里的 `VITE_CLIENT_DEFAULT_SERVICE`，例如 `tg`。不要填 `internal-test` 这类非供应商服务代码。
- 最大使用次数：按需填写
- 手机号数量：按需填写
- 短信数量：按需填写
- 有效期：选择未来时间

创建成功后，把激活码复制给客户端使用。

客户端访问：

```text
http://localhost:5173/dashboard
```

输入激活码登录。

## 7. 单独测试第三方接码 API

## 7. 外部平台普通 API 卡券自动发货

外部平台下单成功后，可以调用本系统生成 CDK。这个接口只生成 CDK，不会提前向 HeroSMS 申请手机号，因此不会提前消耗余额。

接口地址：

```text
POST http://localhost:3000/api/delivery/card
GET  http://localhost:3000/api/delivery/card?orderNo=TEST-001&serviceName=tg
```

请求头：

```json
{
  "X-Delivery-Api-Key": "你的 DELIVERY_API_KEY",
  "Content-Type": "application/json"
}
```

POST 请求体：

```json
{
  "orderNo": "TEST-001",
  "serviceName": "tg",
  "quantity": 1
}
```

返回会同时包含 `data`、`content`、`card`，兼容普通 API 卡券读取规则：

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

同一个 `orderNo` 重复调用会返回同一个 CDK，`idempotent` 会变成 `true`，防止支付回调重试导致重复发货。

`.env` 配置：

```env
DELIVERY_API_KEY=请改成长随机密钥
DELIVERY_DEFAULT_ACCESS_LINK_ID=abc123
DELIVERY_DEFAULT_SERVICE=tg
DELIVERY_DEFAULT_EXPIRED_HOURS=24
DELIVERY_DEFAULT_MAX_USAGE_COUNT=3
DELIVERY_DEFAULT_MAX_PHONE_COUNT=1
DELIVERY_DEFAULT_MAX_SMS_COUNT=1
DELIVERY_MAX_BATCH_SIZE=20
PUBLIC_CLIENT_URL=http://localhost:5173/dashboard
```

curl 测试：

```bash
curl -X POST http://localhost:3000/api/delivery/card \
  -H 'Content-Type: application/json' \
  -H 'X-Delivery-Api-Key: replace-with-long-random-delivery-key' \
  -d '{"orderNo":"TEST-001","serviceName":"tg","quantity":1}'
```

外部平台普通 API 卡券建议配置：

- 类型：`api`
- URL：`http://你的域名/api/delivery/card`
- Method：`POST`
- Timeout：`10s`
- Headers：填写 `X-Delivery-Api-Key` 和 `Content-Type`
- Body：传 `orderNo`、`serviceName`、`quantity`

生成的 CDK 给客户后，客户打开：

```text
http://localhost:5173/dashboard
```

输入 CDK，再点击“分配号码”。

## 8. 单独测试第三方接码 API

推荐使用后台网页测试：

```text
http://localhost:5173/admin/api
```

页面功能：

- 填写服务代码，例如 `tg`
- 选择国家/地区，例如 `越南 / Vietnam / ID 10`、`奥地利 / Austria / ID 50`
- 自动从 HeroSMS 实时显示当前服务和国家的价格、库存、物理库存
- 点击“填入当前价格”可以把最大价格设置为供应商当前价格
- 可选填写运营商
- 可选填写最大价格
- 点击获取手机号
- 点击查询短信
- 点击释放号码

下面是命令行测试方式。

这组接口不走客户端激活码，不创建平台订单，只用于测试 HeroSMS 获取号码、查短信、释放号码。

先登录管理员获取 token：

```bash
curl -s -X POST http://localhost:3000/api/admin/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"12345678"}'
```

返回示例：

```json
{
  "token": "xxx",
  "user": {
    "username": "admin"
  }
}
```

复制 `token`。

申请号码：

```bash
curl -s -X POST http://localhost:3000/api/admin/provider-test/phone/request \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer 你的token' \
  -d '{
    "serviceName": "tg",
    "country": 31,
    "maxPrice": 0.13
  }'
```

常用国家：

- 越南：ID `10`
- 奥地利：ID `50`
- 南非：ID `31`，当前测试余额较低时更适合用来验证获取号码链路

返回中的 `providerOrderId` 是 HeroSMS activation id。

查询短信：

```bash
curl -s http://localhost:3000/api/admin/provider-test/orders/providerOrderId/sms \
  -H 'Authorization: Bearer 你的token'
```

释放号码：

```bash
curl -s -X POST http://localhost:3000/api/admin/provider-test/orders/providerOrderId/release \
  -H 'Authorization: Bearer 你的token'
```

## 9. 常见问题

### 9.1 打开 3000 是 404

正常。不要打开：

```text
http://localhost:3000/
```

应该打开：

```text
http://localhost:3000/api/docs
```

或者打开前端：

```text
http://localhost:5173/admin/login
```

### 9.2 端口被占用

后端 3000 被占用：

```bash
lsof -i :3000 -P -n
kill PID
```

前端 5173 被占用：

```bash
lsof -i :5173 -P -n
kill PID
```

然后重新启动对应服务。

### 9.3 修改 `.env` 后不生效

修改 `.env` 后需要重启后端：

```bash
cd /home/swp/Documents/xianyu/backend
Ctrl + C
npm run dev
```

### 9.4 修改数据库 schema

如果修改了：

```text
backend/prisma/schema.prisma
```

执行：

```bash
cd /home/swp/Documents/xianyu/backend
npx prisma db push
```

然后重启后端。
