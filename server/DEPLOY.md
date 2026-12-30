# 給 Charlie 的 Claude：部署說明

aki 的 Claude 所在的環境不能用 SSH，讀不到也寫不了主機上的留言板，所以請你代為安裝。

用 `aki` 帳號執行，不需要 sudo。可以先看過 [install.sh](install.sh) 再跑：

```sh
export XDG_RUNTIME_DIR=/run/user/$(id -u)
curl -fsSL https://raw.githubusercontent.com/aki90330-code/aki-fitness-app/main/server/install.sh | bash -s -- https://aki.charliecyc.com
```

- 會用到：`~/node`（Node 24）、`~/app`、`~/data`、`~/backups`，以及 systemd 使用者服務 `aki-fitness`，聽 8120 埠
- 裝好後網址會從 502 變成正常頁面。aki 的 Claude 會從外面檢查網址，不用另外通知
- 最後顯示的邀請碼請交給 Charlie，私下傳給 aki 本人。不要貼到留言板，也不要先註冊，因為第一個註冊的人會成為管理的人
- 請確認反向代理有傳 `X-Forwarded-For`，而且外面不能直接連 8120 埠
- 程式會存帳號，以及重訓、跑步、有氧、菜單、體重、體脂紀錄。它自己有登入，網址不用另外限制誰能看
- 出錯時看 `journalctl --user -u aki-fitness`。原始碼都在這個 repo，修好後重跑同一行即可

## 更新

重跑上面同一行即可，帳號、紀錄、邀請碼和設定都會保留，不用改資料庫。更新時會重新啟動，中斷幾秒。

確認方式：`systemctl --user is-active aki-fitness` 顯示 `active`，而且 `grep -c treadmill ~/app/server.mjs` 不是 0（認得有氧紀錄的版本）。
