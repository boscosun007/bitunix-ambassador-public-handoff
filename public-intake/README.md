# Public application intake

公网唯一动态服务，只接收大使申请并写入一行数据库记录。

安全边界：

- 固定监听 `127.0.0.1`，不能改为公网地址；
- 业务路由仅有 `POST /applications`，`GET /healthz` 只供服务器回环检查，公网 Nginx 对 health 固定返回 404；
- 严格校验 JSON 对象、字段集合、类型、枚举、长度与确认项；
- 请求体上限 32 KiB，每 IP 15 分钟最多 5 次；
- 只返回 `{ "accepted": true }`，不返回申请编号或任何数据库数据；
- 只允许使用 `database/public-intake-role.sql.example` 创建的列级 `INSERT` 角色；
- 不包含查询、审核、登录、账户维护或合作方接口。

本地验证：

```bash
npm ci
npm test
```

运行时把 `public.env.example` 复制到 Git 目录之外，填入独立密码并设为 `root:root 600`。生产环境由 systemd 读取该文件，不要在命令行、日志或 Git 中传入真实连接串。
