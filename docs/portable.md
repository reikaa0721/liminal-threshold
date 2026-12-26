# 在 Linux 上交叉打包

优先使用 [Xcode 版本](../ios/README.md)。当没有可用 Mac 时，仓库还提供一个体积小的 Objective-C 入口。它与 Swift 版使用相同的场景清单、网页和应用 ID。运行时通过系统的 UIKit、WebKit 和 AVFAudio 打开应用，无第三方框架。

在 Debian 系统准备 clang-19、lld-19、llvm-19、Python 3 和 Pillow，然后在项目根目录运行以下命令。

```sh
npm ci
npm run build
python3 ios/portable/build.py
unzip -tq build/Nami-FM.ipa
npx playwright install webkit
node docs/verify-package.mjs build/Nami-FM.ipa
```

如使用本地解压的 LLVM，可设置 LLVM_BIN 为工具所在目录。构建使用本项目声明的 Objective-C 接口和链接符号表，目标是 arm64-apple-ios16.0。脚本检查 Mach-O 平台、最低系统版本、签名段和 ZIP 完整性。WebKit 测试直接读取 IPA 内文件，依次检查四个曲目的计时，拒绝联网请求。

这是未签名测试包。它未使用 Xcode 的资源编译器，采用 PNG 图标，未包含 Swift 版的原生错误弹窗。结构检查和 Linux WebKit 无法验证 iOS 原生运行时与实际设备安装。签名步骤见 iOS 文档。
