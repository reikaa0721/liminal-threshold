# NAMI FM · 风景电台

![晴海列车，桌面实拍](docs/desktop.jpg)

一部可以弹奏的旅行电台。按下播放，从海边的小站出发，骑到傍晚的山丘。雨落下来时，钻进路边的咖啡馆。最后一站，在湖边过夜。

[下载与安装 iOS 版](ios/README.md) · [原声制作](composer/README.md) · [构建记录](https://github.com/reikaa0721/liminal-threshold/actions/workflows/ios.yml?query=branch%3Anami-fm) · [手机截图](docs/phone.jpg)

## 听一遍，再演奏一遍

- 拖动波形定位。用底部的四张照片切换地点，按心形键收藏，列表里会出现对应标记。月亮图标可以定时停止。展开图标收起控件，右上角可返回。
- 在风景上从左往右划，音高会上升。越靠近画面上方，触键越响。试着连续奏出七个逐级升高的音。
- 进入「即兴循环」，点红键，在画面上落下第一个音，开始录两小节。录完会按原来的节拍位置自动重放。每个地点各保存一段，支持重录和删除。记录内容是音符位置和时序，无需麦克风。
- 「环境混音」可以只留下现场声。静音音乐，调高海浪和道口铃，就能把一节列车留在耳机里。音量、混音、地点、循环、收藏和旋律保存在当前设备。
- 键盘支持方向键切台、A S D F G H J K L 演奏，空格播放或操作聚焦按钮，Esc 退出面板或沉浸状态。跟随系统减少动态效果设置。

| 频率 | 地点 | 速度 | 插画 |
| --- | --- | --- | --- |
| 82.4 | 晴海列车 | 96 BPM | [海岸](docs/desktop.jpg) |
| 88.6 | 风之丘 | 100 BPM | [黄昏](docs/sunset.jpg) |
| 93.2 | 雨夜喫茶 | 75 BPM | [夜雨](docs/rain.jpg) |
| 101.7 | 银河营地 | 60 BPM | [山湖](docs/stars.jpg) |

地点和频率属于虚构世界。四首曲子合计 7 分 45.6 秒，环境声和演奏声由设备实时合成。

## 本地运行

从独立的 `nami-fm` 分支获取源码，使用 Node.js 22 或更高版本、npm 和 Python 3。

```sh
git clone --branch nami-fm --single-branch https://github.com/reikaa0721/liminal-threshold.git
cd liminal-threshold
npm ci
npm run dev
```

访问 http://localhost:3000 。也可运行 `npm run build`，将 `dist/` 发布到静态服务器，或在允许本地脚本的浏览器直接打开其中的 index.html。所有相对路径均以入口文件为基准，无需账户和 API 密钥。应用面向前台使用。

## 结构

| 文件 | 职责 |
| --- | --- |
| src/stations.ts | 虚构电台、音阶根音、节拍、时长和故事 |
| src/audio.ts | Web Audio 解码队列、播放时钟、两路带低频调制的滤波噪声、随机事件、立体声泛音与循环调度 |
| src/art.ts | Canvas 2D 海面反光、鸟群、雨、星轨、触摸反馈和声波包络。连续慢帧后限为 30 Hz |
| src/main.ts | 输入、可取消的换台、计时器、状态持久化和混音面板 |
| src/style.css | 海蓝、暖黄与玻璃材质变量，横竖屏和安全区布局 |
| composer/ | 原创合成器、乐谱和音频验证。更换曲目后在项目根目录运行 python3 scripts/peaks.py 重建波形 |
| scripts/build.mjs | esbuild 将 TypeScript 打成单个经典脚本。HTTP 版按需请求 MP3，本地文件版用随包脚本读取同样的音频字节，避免 file: 跨域限制 |
| ios/ | Swift 与 WKWebView、打包脚本、模拟器冒烟测试及 Linux 备用打包器 |

## 测试

```sh
npm run build
npx playwright install chromium
npm test
```

可设 `CHROMIUM_PATH` 使用系统 Chromium。五组 Playwright 测试覆盖四个电台、进度定位、混音、收藏、睡眠定时器的设置和取消、录制与删除、连续切台、键盘、触摸及 10 种视口。对已打包的 IPA 运行 `npx playwright install webkit` 后执行 `node docs/verify-package.mjs build/Nami-FM.ipa`，会临时解压应用并在桌面 WebKit 中验证四台离线播放。该检查只加载网页资源。iPhone 模拟器另见 [iOS 文档](ios/README.md)。

截图和性能采样可通过在 5173 端口启动 dist 静态服务后执行 `node docs/capture.mjs` 复现。[采样结果](docs/performance.json) 记录了云端无头 Chromium 在 1440 × 900 下播放五秒时的绘制回调间隔。软件渲染和共享 CPU 会影响结果，不能据此估算手机帧率。

## 素材和设计参考

- 八幅横竖版场景为本项目用 OpenAI 图像生成工具创作。小图由横版生成。NAMI 标志、图标、动态笔触和声景均在项目中实现。
- [Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng) 与 [Caveat](https://github.com/google/fonts/tree/main/ofl/caveat) 使用 SIL Open Font License 1.1。字形子集和两份许可证位于 public/fonts。
- 布局与触控参考 [Apple HIG Layout](https://developer.apple.com/design/human-interface-guidelines/layout)、[Motion](https://developer.apple.com/design/human-interface-guidelines/motion) 和 [WebKit 安全区](https://webkit.org/blog/7929/designing-websites-for-iphone-x/)。探索机制参考 [The Deep Sea](https://neal.fun/deep-sea/) 的连续手势、[Bruno Simon](https://bruno-simon.com/) 的场景输入和 [The Pudding](https://pudding.cool/) 的叙事节奏。未复制这些作品的代码或素材。

无 Mac 环境时，可使用[备用交叉打包器](docs/portable.md)生成未签名测试包。
