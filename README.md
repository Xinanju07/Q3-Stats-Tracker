# Q3 Stats Tracker

[查看进度](https://xinanju07.github.io/Q3-Stats-Tracker/) · [历史记录](https://xinanju07.github.io/Q3-Stats-Tracker/#history) · [往期奖励](https://xinanju07.github.io/Q3-Stats-Tracker/#rewards) · [管理后台](https://xinanju07.github.io/Q3-Stats-Tracker/#admin)

公开查看，仓库所有者管理。打开网页后每 15 秒检查一次共享数据，切回标签页也会检查。GitHub 的缓存和网络可能带来延迟。点击同步状态可手动刷新。

## 使用

1. 在管理后台按提示创建细粒度 GitHub 令牌，只选择此仓库，授予 Contents 读写权限。该权限也允许修改本站源码，请勿分享令牌。令牌仅留在页面内存中，刷新或退出后重新输入。
2. 登录后点击名称旁的铅笔改名。输入幅度并选择加或减，例如从 40% 加 5 个百分点得到 45%。支持一位小数。可填写原因，变化记录显示在历史页。
3. 在后台选日期、写描述并选择一张 20 MB 以内的 JPG、PNG 或 WebP。发布后图片以最长边 1600 像素以内的 JPEG 保存。往期奖励按日期倒序排列，点图可放大。

## 数据与运维

- main 分支由 GitHub Pages 发布。data 分支的 tracker.json 和 photos/ 存放共享数据和奖励图片。请勿把数据分支合入 main 或覆盖该分支。
- 管理端使用 GitHub REST Git 数据接口，基于同一个父提交写入元数据与图片，拒绝非快进更新。仓库写权限由 GitHub 执行。请勿授予不需要的协作者写权限。
- 所有人都可阅读进度、历史、奖励和 Git 提交历史。旧版本的本地记录不会自动公开或导入。请只上传适合公开的内容。
- 本地检查使用 `node --test test.cjs` 和 `node --check app.js`。在 HTTPS 或 localhost 下使用管理功能。
