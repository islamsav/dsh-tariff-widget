# DeepSeek Harness 费率指示器

一个位于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 右下角的紧凑卡片。它显示 DeepSeek API 当前处于高峰还是优惠计费时段，并倒计时到下一次切换。

![DeepSeek Harness 中的费率指示器](docs/preview.png)

**语言：** [English](README.md) · [Русский](README.ru.md) · 中文

## 功能

- **当前费率与倒计时** — 绿色「优惠时段 ×0.5」或红色「高峰时段 ×2」状态、实时时钟，以及距下一次切换的时间。
- **时段一览** — 工作日的峰时段为 UTC 01:00–04:00 和 06:00–10:00，中国法定节假日除外；其余时间均为优惠时段。详见 [DeepSeek 官方计费规则](https://api-docs.deepseek.com/quick_start/pricing/)。
- **本地时间** — 时钟和时段表使用设备的系统时区，界面中没有手动时区切换控件。
- **三种界面语言** — 俄语、中文和英语。首次打开时会跟随浏览器或系统语言，也可以在卡片右上角的下拉列表中手动切换。
- **紧凑模式** — 点击卡片上的箭头即可收起；再次点击卡片（或按 Enter/空格）即可展开。展开状态和语言选择会保存在浏览器本地存储中。
- **注重隐私** — 不发起网络请求，不收集遥测数据，也没有运行时依赖。所有计算都在本地完成，使用设备时钟和内置的 2026–2027 年中国法定节假日；2027 年之后按常规每周时段计算。

## 安装

需要 DeepSeek Harness 0.4.x，无需构建或安装额外依赖。

1. 在 DSH 中打开 **插件 → 添加插件 → 安装第三方插件**。
2. 输入 `https://github.com/islamsav/dsh-tariff-widget` 并确认安装。
3. 如果插件安装后处于停用状态，请启用它。卡片会出现在已打开会话的右下角。

若从本地副本安装，请在输入框中填写包含 `package.json` 的文件夹的完整路径。

## 开发

```sh
git clone https://github.com/islamsav/dsh-tariff-widget.git
cd dsh-tariff-widget
node tests/schedule.test.mjs
```

测试只需要 Node.js 和内置的 `node:test` 模块。开发说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 许可

[MIT](LICENSE) © 2026 islamsav。DeepSeek 和 DeepSeek Harness 是其各自权利人的商标。本项目是独立的社区插件，并非 DeepSeek 官方发布。
