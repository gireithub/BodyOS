#!/usr/bin/env bash
# 项目自定义钩子（start-kit 永不覆盖此文件）
# 可按需取消注释并实现以下函数，在升级或重新生成 start.sh 时会完整保留。

# 本地开发启动前执行（例如准备本地配置、启动辅助服务）
# hook_pre_dev() {
#   :
# }

# 本地开发停止后执行
# hook_post_dev() {
#   :
# }

# 追加自定义质量门禁检查（返回非 0 将阻断提交与发布）
# hook_quality_gate() {
#   :
# }

# 版本号同步扩展（例如同步自定义文档或 OpenAPI 类型）
# 参数: $1 = 裸版本号 (如 1.2.3), $2 = 带 v 标签 (如 v1.2.3)
# hook_version_sync() {
#   local ver="$1" tag="$2"
#   :
# }

# 在交互菜单底部追加自定义菜单项（仅打印展示）
# hook_custom_menu_items() {
#   echo "  c1) 自定义任务示例"
# }

# 处理自定义菜单项或命令行子命令（命中返回 0，未命中返回 1）
# hook_custom_dispatch() {
#   local action="$1"
#   shift || true
#   case "${action}" in
#     c1)
#       echo "执行自定义任务..."
#       return 0
#       ;;
#     *)
#       return 1
#       ;;
#   esac
# }
