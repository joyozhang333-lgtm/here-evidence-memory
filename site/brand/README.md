# 续页 Xuye

续页是一套开源的 AI Agent 长期记忆系统。它让助手在新对话中找回用户以前说过的话，标出原话的出处，看到一个决定后来怎样改变。

标识取一段话末尾的后引号和下一段开头的前引号。两者之间留出书脊。曾经说过的话可以回看，接下来那一页仍由本人写。

## 素材

- `xuye.svg` 是中英文组合标，`zh.svg` 和 `en.svg` 适用于单语场合。字标已经转成矢量轮廓。
- `symbol.svg` 是独立引号图形。浅底用原色或 `ink.svg`，深底用 `reverse.svg`。单色图形另有 `symbol-ink.svg` 与 `symbol-reverse.svg`。
- `xuye.png` 和 `symbol.png` 背景透明。`icon-180.png`、`icon-512.png` 适用于方形图标。分享图分别是 `social-zh.png` 和 `social.png`。
- 图标建议不小于 16 px。组合标建议至少 128 px 宽，四周保留标识高度四分之一的空白。保持原比例，避免拉伸、加投影或更换两枚引号的顺序。
- 使用暖褐 `#8b7355`、墨色 `#2c2a27` 和纸色 `#faf8f5`。字标采用 Noto Serif SC 600 的轮廓，调整了字距与中英文字面大小。

## Xuye

Xuye is an open-source memory system for AI agents. It retrieves earlier conversations with sources, so an agent can see when someone changed their mind. Our symbol pairs a closing quotation mark and the next opening one. The gap forms the spine of a book.

Use `xuye.svg` for the bilingual signature, `en.svg` or `zh.svg` for a single language and `symbol.svg` at small sizes. Use solid ink on light paper and the reversed version on dark surfaces. Keep the aspect ratio and a quarter of the symbol height clear on each side. Allow at least 16 px for the symbol and 128 px for the full signature. Lettering uses outlines of [Noto Serif SC](https://fonts.google.com/noto/specimen/Noto+Serif+SC) at weight 600 with custom spacing and optical sizing.

[中文官网](https://joyozhang333-lgtm.github.io/here-evidence-memory/zh/) · [English](https://joyozhang333-lgtm.github.io/here-evidence-memory/) · [Source](https://github.com/joyozhang333-lgtm/here-evidence-memory)

The SDK and repository keep the name `here-evidence-memory` for compatibility.
