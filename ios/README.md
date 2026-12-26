# NAMI FM · iOS

支持 iOS / iPadOS 16 及以上版本。真机应用使用 arm64，Swift 和系统 WebKit。网页、字体、插画和音乐放在应用的 `Web/` 目录，WebView 只允许从这个目录加载页面。应用使用系统的播放音频会话，前台播放时可以听到音乐。未启用后台音频模式。

## 下载与安装

GitHub Actions 的 **Build and test NAMI FM for iOS** 工作流提供两个产物。下载 **Nami-FM** 并解开外层 ZIP，即可得到 `Nami-FM.ipa`。**iOS-Simulator** 包含模拟器截图和测试报告。

**IPA 未签名，不能直接在 iPhone 上点开安装。** 可在自己的电脑安装 [AltStore Classic](https://faq.altstore.io/altstore-classic/how-to-install-altstore)，按官方说明通过 AltServer 将 AltStore Classic 安装到 iPhone。把 IPA 存入 iPhone 的「文件」，打开 AltStore Classic → My Apps → ＋，选择 IPA，由 AltStore 使用你自己的 Apple 账户完成签名和安装。按系统提示启用开发者模式并信任相应的开发者。免费个人签名通常需每 7 天刷新。不要把 Apple 账户、开发证书或描述文件提交到仓库。

## 在 Mac 上构建

使用带 iOS SDK 和 iPhone 模拟器运行时的完整 Xcode、Node.js 22、Python 3。从仓库根目录执行以下命令。

```sh
npm ci
npm run build
bash ios/build.sh iphoneos
bash ios/build.sh iphonesimulator
bash ios/simulate.sh
```

真机包输出到 `build/Nami-FM.ipa`。构建脚本检查可执行文件的架构、平台和压缩包完整性，输出 SHA-256 校验值。模拟器使用独立编译的副本，测试代码不会进入真机包。测试在全新安装的应用中执行，检查首台标题、播放状态、计时推进、换台结果和本地 MP3 解码，并把报告和截图写入 `build/test/`。模拟器测试不覆盖真机签名、扬声器音质或实体设备性能。
