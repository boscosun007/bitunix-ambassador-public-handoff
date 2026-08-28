# Bitunix Ambassador Public

大使计划的独立公网项目。保留已确认的活动 UI、地区社群、繁中/英文/西语/葡语、申请表，以及一个只写申请的最小 Node 服务。Hero 的“加入社群 · 查看进度”入口会打开公开支持弹窗，访客可明确选择 LATAM、菲律宾、泰国或印度，扫描对应二维码加入公开咨询群，并查看奖励、FAQ 与审核通知说明。

四个 Telegram 邀请和二维码属于公开咨询入口，会出现在浏览器产物中，不能作为审核后私密群使用。群内不得处理 UID、Email、申请资料、密码、验证码、API Key 或 ApiSecret；内部审核和敏感沟通必须使用独立受控渠道。

地图数据固定使用构建期锁定的 `world-atlas 2.0.2`，随前端 bundle 站内发布；浏览器不会向 jsDelivr、unpkg 或其他地图 CDN 发请求。第三方许可随 `THIRD_PARTY_NOTICES.txt` 发布。

本项目不展示大使登录或个人进度查询入口，也不实现认证、申请查询、个人工作台、账户维护或管理接口。“加入社群 · 查看进度”弹窗中的进度区域只说明审核结果会通过报名 Email 或首选联系方式通知；公开咨询群只能回答一般流程问题。审核管理、账户维护、运营数据和合作方凭据属于独立私有系统，其域名、源码与运行配置不得进入本公网仓库或公网发布包。

## 目录

```text
app/page.tsx                 公开落地页与申请表
public/                      明确白名单内的公开图片和二维码
public-intake/               回环监听的最小写入服务
database/                    申请服务专用列级 INSERT 角色示例
scripts/                     构建、逐文件打包、安全扫描与部署
handoff/                     Nginx、运行和验收说明
```

`handoff/` 同时提供公司官网边缘与独立接收服务器的双层 mTLS 模板，以及与运行时字段集合、枚举和长度上限保持同步的 19 字段 JSON 传输契约。intake 仍会执行更严格的 trim、控制字符和 Email 校验；模板只有占位符，不包含真实域名、证书、密钥或公司出口网段。

## 本地开发与验证

要求 Node.js 22.13 或更高版本。

```bash
npm ci
npm run dev
```

完整验证：

```bash
npm run verify
```

该命令执行 Lint、TypeScript 类型检查、静态构建、前端与接口测试、发布产物扫描和仓库扫描。生产构建输出到 `dist/`，默认发布路径为 `/activity/ambassador/`。

如需改公开路径，只能设置以下非敏感构建变量：

```bash
PUBLIC_SITE_BASE_PATH=/activity/ambassador/ \
PUBLIC_API_BASE_PATH=/ambassador-api \
npm run build
```

运行配置只包含公开站点路径和申请 POST 路径，不接受登录、查询、管理后台或其他系统的 Origin。

## 部署到 Bitunix 官网

正式部署到公司官网时，推荐保持浏览器同源：页面仍向 `/ambassador-api/applications` 发起 POST，由公司官网 Nginx/WAF 验证精确 Origin、方法、raw URI、请求体大小并按访客 IP 限流，再通过经过完整服务端证书校验的 mTLS 转发到独立接收 SNI。接收服务器强制验证公司边缘专用客户端证书，可选叠加公司固定出口 CIDR，只将请求转发到本机 `127.0.0.1:3010`。

这条链路不需要改前端 CORS，也不开放 PostgreSQL 或 intake 监听端口。公司边缘和接收端都会剥离 Cookie、Authorization 与访客伪造的转发头；只有公司边缘用 TCP 客户端地址覆盖的访客 IP 会在 mTLS 成功后传给 intake。POST 禁止代理自动重试。

运维和安全团队应一起审阅：

- `handoff/company-edge-nginx.conf.example`；
- `handoff/intake-origin-nginx.conf.example`；
- `handoff/application-submission.schema.json`；
- `handoff/公司官网安全转发交接说明.md`。

所有 `*_REPLACE_ME` 必须在 Git 外的受控配置中替换。完整设计、证书轮换、字段映射、部署顺序和负向验收项见上述交接说明。

## 数据库与申请服务

数据库管理员先审阅并执行 `database/public-intake-role.sql.example`。它不会创建或删除业务表，只为现有申请表创建/收紧独立列级写入角色。

```bash
cd public-intake
npm ci
npm test
```

真实运行配置应放在 `/etc/bitunix-ambassador/public.env`，必须是非符号链接的普通文件，所有者 `root:root`、权限精确为 `600`。部署时还会拒绝未列入示例的环境变量。不要把真实连接串复制到项目目录。

`GET /healthz` 只供服务器通过 `127.0.0.1:3010` 验证服务与数据库最小权限，公网 Nginx 对对应 health 路径固定返回 404。

## 打包与部署

生成严格白名单发布包：

```bash
npm run package:public
```

发布包只有 `dist/` 和运行申请服务所需的 4 个文件；服务器使用 intake 锁文件执行 `npm ci`。

部署脚本只上传该公开包，并永久停止、禁用和 mask 旧完整服务。回滚目标只能是已经成功运行过的上一版公网 release；首次迁移若验证失败，会保留限制性 Nginx 并失败关闭，绝不恢复或启动旧完整平台。

```bash
SSH_KEY_PATH=/absolute/path/to/server-key.pem npm run deploy
```

默认部署验收会写入一条名称以 `Deployment verification` 开头、说明含 release ID 的可识别测试申请，以证明真实 POST 与只写数据库链路正常。该记录不含真实用户资料；如只做重复路由复查，可显式设置 `VERIFY_LIVE_POST=0`。

上线与交接清单见 `handoff/公司官网静态落地页交接说明.md`，安全控制与残余风险见 `SECURITY.md`。
