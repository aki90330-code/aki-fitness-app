#!/usr/bin/env bash
# 安裝或更新雲端伺服器。用要執行它的帳號跑，不需要 sudo。
# 用法：bash install.sh https://雲端網址
set -euo pipefail

SOURCE_URL="${SOURCE_URL:-https://codeload.github.com/aki90330-code/aki-fitness-app/tar.gz/refs/heads/main}"
APP_ORIGIN="${APP_ORIGIN:-https://aki90330-code.github.io}"
PORT="${PORT:-8120}"
NODE_LINE=v24
NODE_DIST="https://nodejs.org/dist/latest-$NODE_LINE.x"

main() {
  umask 077
  [ "$(id -u)" != 0 ] || { echo "請不要用 root 執行，換成要跑這個程式的帳號。"; exit 1; }
  local env_file="$HOME/app/.env" url="${1:-}" work node_file
  if [ ! -f "$env_file" ] && [[ ! "$url" =~ ^https://[A-Za-z0-9.-]+$ ]]; then
    echo "第一次安裝要加上網址，例如：bash install.sh https://example.com"; exit 1
  fi
  work="$(mktemp -d)"; trap "rm -rf '$work'" EXIT
  mkdir -p "$HOME/app" "$HOME/.config/systemd/user"

  if ! "$HOME/node/bin/node" -v 2>/dev/null | grep -q "^$NODE_LINE\."; then
    echo "下載 Node…"
    curl -fsS "$NODE_DIST/SHASUMS256.txt" -o "$work/sums"
    node_file="$(grep -o 'node-v[0-9.]*-linux-x64\.tar\.xz' "$work/sums" | head -1)"
    curl -fsS "$NODE_DIST/$node_file" -o "$work/$node_file"
    (cd "$work" && grep " $node_file\$" sums | sha256sum -c --quiet -)
    mkdir "$work/node" && tar -xJf "$work/$node_file" -C "$work/node" --strip-components=1
    rm -rf "$HOME/node" && mv "$work/node" "$HOME/node"
  fi
  export PATH="$HOME/node/bin:$PATH"

  echo "下載並組裝程式…"
  mkdir "$work/src" && curl -fsS "$SOURCE_URL" | tar -xz -C "$work/src" --strip-components=1
  (cd "$work/src" && npm ci --no-update-notifier --no-audit --no-fund --loglevel=error >/dev/null && npm run -s build >/dev/null 2>&1)
  mv "$work/src/dist/server.mjs" "$HOME/app/server.mjs"
  cp "$work/src/server/aki-fitness.service" "$HOME/.config/systemd/user/"

  if [ ! -f "$env_file" ]; then
    printf '%s\n' "PUBLIC_URL=$url" "APP_ORIGIN=$APP_ORIGIN" "PORT=$PORT" "DATA_DIR=$HOME/data" "BACKUP_DIR=$HOME/backups" \
      "INVITE_CODE=$(node -e 'console.log(require("crypto").randomBytes(6).toString("hex").match(/.{4}/g).join("-"))')" > "$env_file"
  fi

  export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
  systemctl --user daemon-reload
  systemctl --user enable aki-fitness
  systemctl --user restart aki-fitness
  sleep 3
  if ! systemctl --user is-active --quiet aki-fitness; then
    echo "沒有啟動成功："; journalctl --user -u aki-fitness -n 20 --no-pager || true; exit 1
  fi
  echo
  echo "裝好了，正在 $PORT 埠執行。"
  echo "邀請碼：$(sed -n 's/^INVITE_CODE=//p' "$env_file")"
  echo "第一個註冊的人會是管理的人，所以請先只把邀請碼給 app 的主人。"
}

main "$@"
