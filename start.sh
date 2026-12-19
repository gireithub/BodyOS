#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
PORT="${PORT:-5174}"
PREVIEW_PORT="${PREVIEW_PORT:-4174}"

cd "$PROJECT_DIR"

ensure_node_env() {
  # 兼容非交互式终端（如快捷键/脚本工具启动）加载 Homebrew / fnm / nvm 环境
  if ! command -v npm >/dev/null 2>&1; then
    export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.local/share/fnm:$HOME/.fnm:$PATH"
    if command -v fnm >/dev/null 2>&1; then
      eval "$(fnm env)"
    elif [ -s "$HOME/.nvm/nvm.sh" ]; then
      # nvm.sh 内部存在未初始化变量与非零返回判断，加载时临时关闭 -eu
      set +eu
      # shellcheck disable=SC1091
      . "$HOME/.nvm/nvm.sh"
      set -eu
    fi
  fi

  if ! command -v npm >/dev/null 2>&1; then
    echo "❌ 未找到 npm，请先安装 Node.js。"
    exit 1
  fi

  # 首次运行自动安装依赖
  if [ ! -d "$PROJECT_DIR/node_modules" ]; then
    echo "📦 首次运行，正在安装依赖..."
    npm install
  fi
}

get_lan_ip() {
  local ip=""
  if command -v ipconfig >/dev/null 2>&1; then
    ip="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
  fi
  printf '%s' "$ip"
}

probe_bodyos_port() {
  local target_port="$1"
  local url="http://localhost:${target_port}/"

  if lsof -iTCP:"$target_port" -sTCP:LISTEN -t >/dev/null 2>&1; then
    local html_probe=""
    if command -v curl >/dev/null 2>&1; then
      html_probe="$(curl -fsS --max-time 1 "$url" 2>/dev/null || true)"
    fi
    if printf '%s' "$html_probe" | grep -q '<title>BodyOS</title>'; then
      echo "✅ BodyOS 服务已在运行：${url}"
      local lan_ip
      lan_ip="$(get_lan_ip)"
      if [ -n "$lan_ip" ]; then
        echo "📱 iPhone 同 Wi-Fi 访问：http://${lan_ip}:${target_port}/"
      fi
      if command -v open >/dev/null 2>&1; then
        open "$url"
      fi
      exit 0
    fi
    echo "❌ 端口 ${target_port} 已被其他进程占用，请关闭占用进程或使用 PORT=5175 $(basename "$0") 更换端口。"
    exit 1
  fi
}

run_quality_gate() {
  ensure_node_env
  echo "🧪 正在运行单元测试、类型构建与隐私扫描（npm test && npm run build && npm run check:privacy）..."
  if ! (npm test && npm run build && npm run check:privacy); then
    echo "❌ 校验未通过，请先修复上述错误。"
    return 1
  fi
  return 0
}

start_dev() {
  ensure_node_env
  probe_bodyos_port "$PORT"

  local url="http://localhost:${PORT}/"
  local lan_ip
  lan_ip="$(get_lan_ip)"

  echo "🚀 正在启动 BodyOS 本地开发服务：${url}"
  if [ -n "$lan_ip" ]; then
    echo "📱 iPhone 同 Wi-Fi 访问：http://${lan_ip}:${PORT}/"
  fi
  echo "💡 按 Ctrl + C 可停止服务"
  exec npx vite --host --port "$PORT" --strictPort --open
}

start_pwa_preview() {
  ensure_node_env
  probe_bodyos_port "$PREVIEW_PORT"

  echo "🔨 正在构建生产版 PWA 并执行隐私扫描..."
  npm run build
  npm run check:privacy

  local url="http://localhost:${PREVIEW_PORT}/"
  local lan_ip
  lan_ip="$(get_lan_ip)"

  echo "🚀 正在启动 BodyOS PWA 生产预览（含 Service Worker 离线缓存）：${url}"
  if [ -n "$lan_ip" ]; then
    echo "📱 iPhone 同 Wi-Fi 访问：http://${lan_ip}:${PREVIEW_PORT}/"
  fi
  echo "💡 按 Ctrl + C 可停止服务"
  exec npx vite preview --host --port "$PREVIEW_PORT" --strictPort --open
}

run_local_check() {
  if run_quality_gate; then
    echo ""
    echo "✅ BodyOS 全量本地体检通过（单测 + TypeScript/PWA 构建 + 隐私扫描）！"
  else
    exit 1
  fi
}

print_github_links() {
  local origin_url="$1"
  local cleaned owner repo

  cleaned="${origin_url%.git}"
  owner=""
  repo=""

  if [[ "$cleaned" =~ ^https?://github\.com/([^/]+)/([^/]+)$ ]]; then
    owner="${BASH_REMATCH[1]}"
    repo="${BASH_REMATCH[2]}"
  elif [[ "$cleaned" =~ ^git@github\.com:([^/]+)/([^/]+)$ ]]; then
    owner="${BASH_REMATCH[1]}"
    repo="${BASH_REMATCH[2]}"
  elif [[ "$cleaned" =~ ^ssh://git@github\.com/([^/]+)/([^/]+)$ ]]; then
    owner="${BASH_REMATCH[1]}"
    repo="${BASH_REMATCH[2]}"
  fi

  if [ -n "$owner" ] && [ -n "$repo" ]; then
    local lower_owner
    lower_owner="$(printf '%s' "$owner" | tr '[:upper:]' '[:lower:]')"
    echo "📦 GitHub Actions 自动部署进度（约 1 分钟完成）："
    echo "   https://github.com/${owner}/${repo}/actions"
    echo "📱 iPhone 17 / GitHub Pages 访问地址："
    echo "   https://${lower_owner}.github.io/${repo}/"
    echo "💡 部署变绿后，iPhone 联网打开 App 顶部会出现「发现新版本可用」更新条（训练中不会自动打断）。"
  fi
}

assert_no_private_files_tracked() {
  local private_regex='(^|/)(\.env(\..*)?|\.pat|.*\.token|.*pat.*\.txt|.*token.*\.txt|bodyos-backup.*\.json|bodyos-emergency.*\.json|state\.json|plans\.json)$|^docs/DESIGN\.md$|^(logs|backups)/'
  local tracked_hits staged_hits untracked_hits
  tracked_hits="$(git -c core.quotepath=false ls-files 2>/dev/null | grep -E "$private_regex" || true)"
  staged_hits="$(git -c core.quotepath=false diff --cached --name-only 2>/dev/null | grep -E "$private_regex" || true)"
  untracked_hits="$(git -c core.quotepath=false ls-files --others --exclude-standard 2>/dev/null | grep -E "$private_regex" || true)"

  if [ -n "$tracked_hits" ] || [ -n "$staged_hits" ] || [ -n "$untracked_hits" ]; then
    echo "🛑 安全拦截：检测到个人隐私或数据文件处于 Git 跟踪、暂存或未忽略状态，已中止操作！"
    printf '%s\n%s\n%s\n' "$tracked_hits" "$staged_hits" "$untracked_hits" | sed '/^$/d' | sort -u | sed 's/^/   - /'
    return 1
  fi
  return 0
}

read_working_package_version() {
  node -e '
    const fs = require("fs");
    try {
      const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
      const v = typeof pkg.version === "string" ? pkg.version.trim() : "";
      process.stdout.write(v || "0.1.0");
    } catch {
      process.stdout.write("0.1.0");
    }
  '
}

read_head_package_version() {
  local head_pkg
  head_pkg="$(git show HEAD:package.json 2>/dev/null || true)"
  if [ -z "$head_pkg" ]; then
    return 0
  fi
  printf '%s' "$head_pkg" | node -e '
    const fs = require("fs");
    try {
      const raw = fs.readFileSync(0, "utf8");
      const pkg = JSON.parse(raw);
      const v = typeof pkg.version === "string" ? pkg.version.trim() : "";
      process.stdout.write(v);
    } catch {
      // Ignore invalid HEAD package.json
    }
  '
}

sync_lockfile_version() {
  local target_version="$1"
  node -e '
    const fs = require("fs");
    const next = process.argv[1];
    if (!next || !fs.existsSync("package-lock.json")) process.exit(0);
    const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
    let changed = false;
    if (lock.version !== next) {
      lock.version = next;
      changed = true;
    }
    if (lock.packages && lock.packages[""] && lock.packages[""].version !== next) {
      lock.packages[""].version = next;
      changed = true;
    }
    if (changed) {
      fs.writeFileSync("package-lock.json", JSON.stringify(lock, null, 2) + "\n", "utf8");
    }
  ' "$target_version"
}

bump_project_version() {
  local level="${1:-patch}"
  node -e '
    const fs = require("fs");
    const level = process.argv[1] || "patch";
    const pkgPath = "package.json";
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    const rawVersion = String(pkg.version || "0.1.0").replace(/[-+].*$/, "");
    const parts = rawVersion.split(".").map((n) => parseInt(n, 10) || 0);
    while (parts.length < 3) parts.push(0);
    if (level === "major") {
      parts[0] += 1; parts[1] = 0; parts[2] = 0;
    } else if (level === "minor") {
      parts[1] += 1; parts[2] = 0;
    } else {
      parts[2] += 1;
    }
    const next = parts.join(".");
    pkg.version = next;
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
    if (fs.existsSync("package-lock.json")) {
      const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
      lock.version = next;
      if (lock.packages && lock.packages[""]) lock.packages[""].version = next;
      fs.writeFileSync("package-lock.json", JSON.stringify(lock, null, 2) + "\n", "utf8");
    }
    process.stdout.write(next);
  ' "$level"
}

is_git_auth_error() {
  local msg="${1:-}"
  printf '%s' "$msg" | grep -Eiq 'Invalid username or token|Password authentication is not supported|Authentication failed|could not read Username|could not read Password|Permission to .* denied|Write access to repository not granted|The requested URL returned error: 403|Permission denied \(publickey\)|support for password authentication was removed'
}

print_git_auth_help() {
  local origin_url="$1"
  local branch="$2"
  echo ""
  echo "🔐 检测到 GitHub 鉴权失败（非网络问题，已跳过无意义的 HTTP/1.1 重试）。"
  if [[ "$origin_url" =~ ^https?://github\.com/ ]]; then
    echo "   原因：当前 HTTPS 凭据无效或已过期，GitHub 已不再支持账户密码推送，请使用 Personal Access Token (PAT)。"
    echo "   修复步骤："
    echo "   1) 清除本机缓存的失效 GitHub 凭据（macOS 钥匙串）："
    echo "      printf \"protocol=https\\nhost=github.com\\n\\n\" | git credential reject"
    echo "   2) 重新推送并按提示输入 GitHub 用户名与新的 PAT（密码栏粘贴 PAT）："
    echo "      git push -u origin ${branch}"
    echo "      （Fine-grained PAT 需授予该仓库 Contents: Read & Write；Classic PAT 需勾选 repo）"
    echo "   3) 或改用 SSH 方式推送（需提前在 GitHub 配置本机 SSH 公钥）"
  else
    echo "   请检查当前远程仓库的 SSH 密钥或访问权限（例如执行：ssh -T git@github.com）。"
  fi
}

sync_to_github() {
  local bump_level="${1:-patch}"

  if ! command -v git >/dev/null 2>&1; then
    echo "❌ 未找到 git，请先安装 Git。"
    exit 1
  fi

  if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    echo "❌ 当前目录还不是 Git 仓库，请先执行：git init && git branch -M main && git remote add origin <你的仓库地址>"
    exit 1
  fi

  local origin_url
  if ! origin_url="$(git remote get-url origin 2>/dev/null)"; then
    echo "❌ 未配置远程仓库 origin，请先执行：git remote add origin <你的仓库地址>"
    exit 1
  fi

  local branch
  if ! branch="$(git symbolic-ref --short HEAD 2>/dev/null)" || [ -z "$branch" ]; then
    echo "❌ 当前处于 Detached HEAD（游离提交状态），请先切换到具体分支（如 git checkout main）后再同步。"
    exit 1
  fi

  echo "🔍 正在检查工作区变更（分支：${branch}）..."
  assert_no_private_files_tracked || exit 1

  local status_output
  status_output="$(git -c core.quotepath=false status --short)"

  local has_remote_branch=0
  local ls_remote_rc=0
  local ls_remote_err=""
  local attempt
  for attempt in 1 2 3; do
    ls_remote_rc=0
    if [ "$attempt" -eq 1 ]; then
      ls_remote_err="$(git ls-remote --exit-code --heads origin "$branch" 2>&1 >/dev/null)" || ls_remote_rc=$?
    else
      echo "⚠️  连接远程仓库失败，正在使用 HTTP/1.1 进行第 ${attempt}/3 次重试..."
      sleep 2
      ls_remote_err="$(git -c http.version=HTTP/1.1 ls-remote --exit-code --heads origin "$branch" 2>&1 >/dev/null)" || ls_remote_rc=$?
    fi
    if [ "$ls_remote_rc" -eq 0 ] || [ "$ls_remote_rc" -eq 2 ]; then
      break
    fi
    if is_git_auth_error "$ls_remote_err"; then
      break
    fi
  done
  if [ "$ls_remote_rc" -eq 0 ]; then
    has_remote_branch=1
    git fetch origin "$branch" --quiet || git -c http.version=HTTP/1.1 fetch origin "$branch" --quiet || true
  elif [ "$ls_remote_rc" -eq 2 ]; then
    has_remote_branch=0
  elif is_git_auth_error "$ls_remote_err"; then
    echo "❌ 无法连接远程仓库 origin（Git 鉴权失败）。"
    if [ -n "$ls_remote_err" ]; then
      printf '%s\n' "$ls_remote_err" | sed 's/^/   详情：/'
    fi
    print_git_auth_help "$origin_url" "$branch"
    exit 1
  else
    echo "❌ 无法连接远程仓库 origin（git ls-remote 失败），请检查网络或 Git 鉴权。"
    if [ -n "$ls_remote_err" ]; then
      printf '%s\n' "$ls_remote_err" | sed 's/^/   详情：/'
    fi
    exit 1
  fi

  local ahead_count=0
  local behind_count=0
  if [ "$has_remote_branch" -eq 1 ]; then
    ahead_count="$(git rev-list --count "origin/${branch}..HEAD" 2>/dev/null || echo 0)"
    behind_count="$(git rev-list --count "HEAD..origin/${branch}" 2>/dev/null || echo 0)"
  fi

  if [ "$has_remote_branch" -eq 1 ] && [ -z "$status_output" ] && [ "$ahead_count" -eq 0 ]; then
    if [ "$behind_count" -gt 0 ]; then
      echo "⬇️  本地无新改动，远端有 ${behind_count} 条更新，正在同步拉取..."
      git pull --rebase origin "$branch"
      echo "✅ 已同步到 GitHub 最新版本。"
    else
      echo "✅ 工作区干净且与 GitHub（origin/${branch}）已完全同步，无需提交。"
    fi
    exit 0
  fi

  if [ "$has_remote_branch" -eq 0 ] && [ -z "$status_output" ] && ! git rev-parse --verify HEAD >/dev/null 2>&1; then
    echo "❌ 仓库尚无任何提交且工作区为空，无需同步。"
    exit 0
  fi

  local bumped_version=""
  local auto_bumped=0
  if [ -n "$status_output" ]; then
    echo "📝 检测到以下文件变更："
    printf '%s\n' "$status_output"
    echo ""

    if ! run_quality_gate; then
      echo "❌ 校验未通过，已中止提交与推送。"
      exit 1
    fi

    if [ "$bump_level" != "none" ]; then
      local head_version working_version
      head_version="$(read_head_package_version)"
      working_version="$(read_working_package_version)"
      if [ -n "$head_version" ] && [ -n "$working_version" ] && [ "$working_version" != "$head_version" ]; then
        bumped_version="$working_version"
        sync_lockfile_version "$working_version"
        echo "🏷️  检测到工作区已变更版本号（v${head_version} → v${working_version}），沿用当前版本不重复递增"
      else
        bumped_version="$(bump_project_version "$bump_level")"
        auto_bumped=1
        echo "🏷️  自动递增版本号至：v${bumped_version}"
      fi
    fi

    echo "📦 正在暂存变更（docs/DESIGN.md、备份 JSON、state/plans/logs 与 .env* 已自动忽略）..."
    git add -A
    if ! assert_no_private_files_tracked; then
      git reset --quiet || true
      if [ "$auto_bumped" -eq 1 ]; then
        git checkout -- package.json package-lock.json 2>/dev/null || true
      fi
      exit 1
    fi

    if ! git diff --cached --quiet; then
      local staged_files file_count first_file second_file timestamp commit_msg version_tag
      staged_files="$(git -c core.quotepath=false diff --cached --name-only)"
      file_count="$(printf '%s\n' "$staged_files" | sed '/^$/d' | wc -l | tr -d ' ')"
      first_file="$(printf '%s\n' "$staged_files" | sed -n '1p')"
      second_file="$(printf '%s\n' "$staged_files" | sed -n '2p')"
      timestamp="$(date '+%Y-%m-%d %H:%M')"

      if [ -n "$bumped_version" ]; then
        version_tag="(v${bumped_version})"
      else
        version_tag=""
      fi

      if [ "$file_count" -eq 1 ]; then
        commit_msg="chore${version_tag}: sync ${first_file} (${timestamp})"
      elif [ "$file_count" -eq 2 ]; then
        commit_msg="chore${version_tag}: sync ${first_file}, ${second_file} (${timestamp})"
      else
        commit_msg="chore${version_tag}: sync ${first_file} 等 ${file_count} 个文件 (${timestamp})"
      fi

      echo "✍️  自动提交：${commit_msg}"
      if [ "$bump_level" = "none" ]; then
        SKIP_AUTO_BUMP=1 git commit -m "$commit_msg"
      else
        git commit -m "$commit_msg"
      fi
    fi
  else
    if [ "$has_remote_branch" -eq 0 ]; then
      echo "📤 远端尚无分支 ${branch}，将推送本地已有提交到 GitHub..."
    else
      echo "📤 工作区无新修改，但有 ${ahead_count} 个未推送提交，直接同步到 GitHub..."
    fi
  fi

  assert_no_private_files_tracked || exit 1

  if [ "$has_remote_branch" -eq 1 ]; then
    local pre_rebase_head
    pre_rebase_head="$(git rev-parse HEAD)"
    echo "⬇️  正在拉取并变基远端更新（git pull --rebase origin ${branch}）..."
    if ! git pull --rebase origin "$branch"; then
      echo "⚠️  变基合并冲突，已自动中止 rebase 以保持仓库干净，请手动解决远端差异后重试。"
      git rebase --abort 2>/dev/null || true
      exit 1
    fi
    if [ "$(git rev-parse HEAD)" != "$pre_rebase_head" ] && [ "$behind_count" -gt 0 ]; then
      echo "🧪 变基合入了远端更新，正在重跑全量校验..."
      if ! run_quality_gate; then
        echo "❌ 变基后校验未通过，已中止推送。"
        exit 1
      fi
    fi
  fi

  echo "⬆️  正在推送到 GitHub（origin/${branch}）..."
  local push_ok=0
  local push_err_file=""
  local push_err=""
  local push_auth_failed=0
  for attempt in 1 2 3; do
    push_err_file="$(mktemp)"
    push_err=""
    if [ "$attempt" -eq 1 ]; then
      if git push -u origin "$branch" 2>"$push_err_file"; then
        cat "$push_err_file" >&2
        rm -f "$push_err_file"
        push_ok=1
        break
      fi
    else
      echo "⚠️  推送失败，正在使用 HTTP/1.1 进行第 ${attempt}/3 次重试..."
      sleep 2
      if git -c http.version=HTTP/1.1 push -u origin "$branch" 2>"$push_err_file"; then
        cat "$push_err_file" >&2
        rm -f "$push_err_file"
        push_ok=1
        break
      fi
    fi
    push_err="$(cat "$push_err_file")"
    cat "$push_err_file" >&2
    rm -f "$push_err_file"
    if is_git_auth_error "$push_err"; then
      push_auth_failed=1
      break
    fi
  done
  if [ "$push_ok" -ne 1 ]; then
    if [ "$push_auth_failed" -eq 1 ]; then
      print_git_auth_help "$origin_url" "$branch"
    else
      echo "❌ 推送到 GitHub（origin/${branch}）失败，请检查网络或 Git 鉴权。"
    fi
    exit 1
  fi

  echo ""
  if [ -n "$bumped_version" ]; then
    echo "✅ 已成功同步 v${bumped_version} 到 GitHub（分支：${branch}）！"
  else
    echo "✅ 已成功同步到 GitHub（分支：${branch}）！"
  fi
  if [ "$branch" = "main" ]; then
    print_github_links "$origin_url"
  fi
}

read_package_version_fast() {
  local v=""
  if [ -f "package.json" ]; then
    v="$(sed -nE 's/^[[:space:]]*"version"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/p' package.json | head -n 1 || true)"
  fi
  printf '%s' "${v:-0.1.0}"
}

read_head_version_fast() {
  local v=""
  if command -v git >/dev/null 2>&1 && git rev-parse --verify HEAD >/dev/null 2>&1; then
    v="$(git show HEAD:package.json 2>/dev/null | sed -nE 's/^[[:space:]]*"version"[[:space:]]*:[[:space:]]*"([^"]+)".*/\1/p' | head -n 1 || true)"
  fi
  printf '%s' "$v"
}

compute_next_version() {
  local raw="${1:-0.1.0}"
  local level="${2:-patch}"
  local base="${raw%%[-+]*}"
  local maj=0 min=0 pat=0
  IFS='.' read -r maj min pat <<EOF
$base
EOF
  maj="${maj:-0}"
  min="${min:-0}"
  pat="${pat:-0}"
  case "$level" in
    major)
      maj=$((maj + 1))
      min=0
      pat=0
      ;;
    minor)
      min=$((min + 1))
      pat=0
      ;;
    *)
      pat=$((pat + 1))
      ;;
  esac
  printf '%s.%s.%s' "$maj" "$min" "$pat"
}

show_usage() {
  echo "用法：$(basename "$0") [1|start|2|sync|3|4|5|preview|6|check] [patch|minor|major|none]"
  echo "  1 / start          启动本地开发服务并打开浏览器（默认，端口 ${PORT}）"
  echo "  2 / sync [level]   校验 + 隐私拦截 + 常规升版（默认 patch，可传 minor/major/none）并推送 GitHub"
  echo "  3                  同步到 GitHub · 功能更新（minor 升版）"
  echo "  4                  同步到 GitHub · 重大版本（major 升版）"
  echo "  5 / preview        构建并启动 PWA 生产预览（含 Service Worker，端口 ${PREVIEW_PORT}）"
  echo "  6 / check          全量本地体检（单测 + 类型构建 + 隐私扫描，不提交）"
}

ACTION=""
BUMP_LEVEL="patch"
if [ $# -gt 0 ]; then
  case "$1" in
    1|start|dev)
      ACTION="1"
      ;;
    2|sync|push|github)
      ACTION="2"
      if [ $# -gt 1 ]; then
        case "$2" in
          patch|minor|major|none) BUMP_LEVEL="$2" ;;
          *)
            echo "❌ 无效版本号递增级别：$2（可选：patch / minor / major / none）"
            exit 1
            ;;
        esac
      fi
      ;;
    3)
      ACTION="2"
      BUMP_LEVEL="minor"
      ;;
    4)
      ACTION="2"
      BUMP_LEVEL="major"
      ;;
    5|preview|pwa)
      ACTION="5"
      ;;
    6|check|test)
      ACTION="6"
      ;;
    -h|--help)
      show_usage
      exit 0
      ;;
    *)
      echo "❌ 未知参数：$1"
      show_usage
      exit 1
      ;;
  esac
elif [ -t 0 ]; then
  cur_ver="$(read_package_version_fast)"
  head_ver="$(read_head_version_fast)"
  if [ -n "$head_ver" ] && [ "$cur_ver" != "$head_ver" ]; then
    patch_label="沿用当前 v${cur_ver}"
    minor_label="沿用当前 v${cur_ver}"
    major_label="沿用当前 v${cur_ver}"
  else
    next_patch="$(compute_next_version "$cur_ver" patch)"
    next_minor="$(compute_next_version "$cur_ver" minor)"
    next_major="$(compute_next_version "$cur_ver" major)"
    patch_label="v${cur_ver} → v${next_patch}"
    minor_label="v${cur_ver} → v${next_minor}"
    major_label="v${cur_ver} → v${next_major}"
  fi

  echo "=========================================="
  echo "  BodyOS 个人身体管理与训练康复系统 (v${cur_ver})"
  if [ -n "$head_ver" ] && [ "$cur_ver" != "$head_ver" ]; then
    echo "  工作区版本已更新：v${head_ver} → v${cur_ver}（本次推送不重复递增）"
  fi
  echo "=========================================="
  echo "  1) 本地开发启动（默认，直接回车 · 端口 ${PORT}）"
  echo "  2) 同步到 GitHub · 常规更新 patch（${patch_label}）"
  echo "  3) 同步到 GitHub · 功能更新 minor（${minor_label}）"
  echo "  4) 同步到 GitHub · 重大版本 major（${major_label}）"
  echo "  5) PWA 生产预览（build + preview · 端口 ${PREVIEW_PORT}）"
  echo "  6) 全量本地体检（单测 + 构建 + 隐私扫描）"
  echo "=========================================="
  printf "请选择 [1/2/3/4/5/6] (默认 1): "
  read -r choice || choice=""
  choice="${choice:-1}"
  case "$choice" in
    1) ACTION="1" ;;
    2) ACTION="2"; BUMP_LEVEL="patch" ;;
    3) ACTION="2"; BUMP_LEVEL="minor" ;;
    4) ACTION="2"; BUMP_LEVEL="major" ;;
    5) ACTION="5" ;;
    6) ACTION="6" ;;
    *)
      echo "❌ 无效选择：${choice}，请输入 1、2、3、4、5 或 6。"
      exit 1
      ;;
  esac
else
  # 非交互式环境（如快捷键/脚本启动）默认直接启动本地开发服务
  ACTION="1"
fi

case "$ACTION" in
  1) start_dev ;;
  2) sync_to_github "$BUMP_LEVEL" ;;
  5) start_pwa_preview ;;
  6) run_local_check ;;
esac
