# 一页学习社 · 每日英语闯关 V1.0

> 每天一页，进步一点。
> 教材同步、每日任务驱动、游戏化的儿童英语自主学习网页。

## 本地启动

项目无构建步骤、无外部依赖（无CDN、无在线字体、无远程图片），通过任意本地 HTTP 服务器即可运行：

```bash
# 方式一：Python（推荐）
cd onepage-english
python -m http.server 8080

# 方式二：Node.js
npx serve onepage-english
```

然后浏览器访问 **http://localhost:8080**

> 注意：必须通过 HTTP 服务器访问（不能直接双击 index.html），
> 因为浏览器禁止 file:// 协议下的 fetch 与 ES Modules。

## 功能一览

- **两个一级导航**：学习 Learn / 我的 Profile
- **学习**：年级/教材/学期/单元选择 → 每日任务首页 → 六个学习关卡 → 学习结果页
- **六个关卡**（第1–5关每关都包含本单元全部短语/语块 chunk，共 72 条；第6关专考本单元全部句型，共 56 条）：
  1. 耳朵热身站（动态单词卡：听 Listen → 读 Repeat → 想 Recall → 评 Check；切词时旧卡以「贴纸揭起」动效卷角飞出、新卡落下贴平；短语卡同样带教材音频）
  2. 单词连连看（中英配对 / 图词配对 / 听音选词，点击式交互；单词与短语分组出题，短语无插画只出中英/听音）
  3. 字母修理铺（缺失字母补全 / 字母重排，支持键盘，正确处理重复字母；单词每题至少拼写 3 个字母；短语只出「补全字母」并保留空格、斜杠等分隔符）
  4. 英语小侦探（英英释义双向选择题 + 中文↔英文短语双向题，JSON 题库，难度 1–3 星混合；作答后弹出结果弹窗，答对放彩带、答错弹窗摇晃）
  5. 记忆大挑战（综合题型 + 薄弱词优先 + 错词当轮重现 + 星级评价；每个短语各出一题；单词首次出现时自动播放发音，不泄露答案的题型才自动播放）
  6. 句型拼拼乐（连词成句：给出中文，把打乱的单词块按正确语序拼成完整英文句型；支持点击、撤销、重置与键盘数字键/退格/回车；作答前不播放英文音频以免泄露答案，拼对后播放教材原音；需先完成前五关解锁）
- **我的**：学习概览 / 学习日历 / 单元掌握 / 错词复习本（多维度筛选）/ 设置（自动播放、跟读等待、提示音、减少动画、数据导入导出、清空二次确认、日期模拟测试模式）
- **逐词点按释义**：听读例句和较长英英释义可点词查看中文；测评目标词、第二关配对词及英文单词选项不显示释义，避免泄露答案。本地词典支持常见词形还原，离线可用
- **音频**：教材单词原音使用 MP3 时间戳片段（真实发音，已完成人工校对）；99 个教材单词的例句优先播放本地克隆 MP3，文件缺失时回退本机英语 TTS、0.8 倍语速；语块和句型仍使用本机 TTS
- **绘本插画**：8 个单元主题横幅与 99 个教材单词独立配图；单词卡展示词义场景，连连看自动启用图词配对，全部资源本地加载
- **本地保存**：LocalStorage 全量学习状态，刷新/重开自动恢复；schemaVersion 支持后续升级

## 内容说明

| 内容 | 来源 | 状态 |
|---|---|---|
| 教科版英语五年级上册 U1–U7 + Review | 教材 Word List / Chunks and Sentence Stems 页提取 | **五关完整可用**；英英释义/例句/音标为教研编写内容（非教材原文），共 99 词、198 道双向英英题 |
| Word List.mp3 / Chunks and Sentence Stems.mp3 | 随书音频，时间戳经波形工具人工校对 | 227 个片段均为 `verified: true` |
| 本地点词词典 | 按本课程学习文本编写 | 559 个基础词条，覆盖 643 种词形，无联网翻译 |
| 本地声音克隆例句 | GPT-SoVITS v2 CPU + 教材参考样音 A | 99 条 MP3 已接入第一关，共约 3.39 MB；技术检查 99/99 通过，且全部 99 条已由用户人工试听审核 |
| 短语/语块（chunk） | 教材 Chunks and Sentence Stems 页提取 | 72 条，**每天本单元全部短语进入五关**；短语暂无插画、音标、例句与英文释义 |
| 句型（sentenceStem） | 同上 | 56 条，**每天本单元全部句型进入第6关句型测验**；同样暂无插画、音标与例句 |

## 本地声音克隆与技术校对

完整复用流程见 [`小学英语音频生成.md`](小学英语音频生成.md)，包含新增例句、参考样音、ARPAbet 重音校正、批量生成、试听验收和小程序接入。

模型、依赖和缓存位于 `D:\workbuddy-runtimes`，不会打包进网页或小程序。合成只在本机进行，正式小程序只需复用生成后的 MP3，不在手机端运行模型；99 条音频共约 3.39 MB，可随小程序本地打包。

- WorkBuddy 内置预览试听页：直接打开项目根目录的 `audio-review.html`，使用相对路径加载清单、技术报告和 99 条 MP3，不需要另开本地服务。
- 本地浏览器试听页：`http://127.0.0.1:8931/audio-review.html`（需先启动项目的 8931 端口服务）。
- 启动本机合成服务：`D:\workbuddy-runtimes\gpt-sovits-env\python.exe tools/start_voice_clone.py`。
- 另开终端生成单条：`D:\workbuddy-runtimes\gpt-sovits-env\python.exe tools/synthesize_voice_clone.py --only gz-5a-u1-w01`；省略 `--only` 可生成清单中的其余条目。
- 清单：`tools/voice-clone/example-manifest.json`；输出：`assets/audio/examples/<词汇ID>.mp3`。
- 技术校对：`D:\workbuddy-runtimes\gpt-sovits-env\python.exe tools/validate_example_audio.py`，报告写入 `tools/voice-clone/audio-validation.json`。
- 技术检查覆盖文件完整性、解码、编码、时长、音量和异常语速，不等同于人工发音听审；正式发布前仍需确认教材及朗读者声音的授权范围包含声音克隆。

## 后续录入教材/音频/题库的操作说明

1. **新增/修改单元与词汇**：直接编辑 `data/units.json`、`data/vocabulary.json` 和
   `data/audio-map.json`，保持现有字段结构并运行数据自检。
   首次导入教材时使用的历史构建脚本已归档，不再作为日常录入入口，避免覆盖已校对音频和后续教研内容。

2. **校对音频时间戳（波形时间轴工具）**：启动本地服务器后访问
   `http://127.0.0.1:8931/tools/audio-review.html`：
   - 点击列表任意一行 → 上方显示**波形时间轴**，自动定位到该词片段（前后各3秒上下文）；
   - 右上角黄色牌子实时显示**播放到第几秒**，红色竖线为播放头；
   - 「▶ 播放片段」试听，或**点击波形任意位置**从该处播放；
   - **拖动绿色「始」/「终」手柄**调整边界，也可边听边按 `[` / `]` 把当前播放位置设为开始/结束；
   - 下方整条波形为完整音频概览，点击跳转；`空格` 播放/暂停，`←` `→` 微调0.1秒；
   - 听准后点该行「✓ 校对完成」。修改自动暂存浏览器，最后点「导出 audio-map.json」并覆盖 `data/audio-map.json`。
   校对为 `verified: true` 后，学习页的「时间戳待校对」标签会自动消失。
   也可以直接手工编辑 `data/audio-map.json` 中 segment 的 `start`/`end`（秒）。

   技术说明：音频播放使用 Web Audio API 解码后精确寻址，
   **不依赖服务器的 HTTP Range 支持**，`python -m http.server` 即可正常工作。

3. **录入英英释义题库（半自动流水线）**：在 `tools/textbook-defs.json` 中按词汇ID
   填写 `phonetic`（音标）、`definition`（英英释义）、`example`（例句）、`difficulty`（1–3），
   然后运行：
   ```bash
   python tools/enrich_textbook.py
   ```
   脚本会把释义/例句/音标合并进 `vocabulary.json`，并为每词自动生成双向英英题
   （`def2word` 释义选词 + `word2def` 词选释义，各1题，干扰项取同单元3个词、固定种子可重现），
   同时将单元状态置为 `ready`（五关解锁）。也可以直接在 `data/questions.json` 中按现有格式手工追加题目，
   程序会自动随机排列选项并按ID/文本判定答案。

4. **维护单词插画**：单词原图与网页图按词汇ID存放在 `assets/illustrations/words/`。运行
   `python tools/process_word_art.py` 可批量裁去原图底部10%并生成 600px WebP（需先启动8931端口的本地服务）。
   程序会为每个 `type: word` 条目自动使用 `assets/illustrations/words/<词汇ID>.webp`；语块和句型保留字母卡。

5. **调整学习计划**：编辑 `data/learning-plans.json`（7天模板、每日新词量、复习间隔）。

6. **数据自检**：运行 `node tests/validate-data.js` 检查重复ID、缺失字段、错误答案、无效时间戳、99张单词插画及99条例句音频。
   浏览器验收脚本（需先启动本地预览）：`tests/textbook_e2e.py`（五关全流程）、
   `tests/chunks_in_levels_test.py`（短语进入五关）、`tests/level4_modal_level1_peel_test.py`（第四关弹窗与第一关揭起动效）、
   `tests/mobile_one_screen_test.py`（手机端五关一屏可见）、`tests/stems_level_test.py`（第6关句型测验）。
7. **维护点词词典**：编辑 `data/glossary.json` 的 `entries`；词条值为该课程语境下的简明中文释义。
   运行 `node tests/glossary.test.mjs` 可检查所有学习文本是否都有释义。

## 在线试用与微信小程序

当前目录是 **H5 网页工程**，可部署到任意支持 HTTPS 的静态网站托管服务，上传整个目录并保留文件结构即可。
它不能原样作为微信小程序上传；微信试用需要另建原生小程序工程。原学习逻辑和 JSON 内容可以复用，
但页面、路由、本地存储和音频播放器需要适配小程序 API；较大的 MP3 还需采用合适的资源加载方案。

原生小程序版本开发并校验完成后，在 WorkBuddy 中：

1. 点击小程序应用卡片打开预览；
2. 点击预览右上角「分享 / Share」；
3. 选择「试用小程序」扫码创建，或「绑定已有小程序」扫码授权；
4. 在分享面板发布对应版本，然后从已发布版本的二维码入口获取小程序码。

修改代码后需要在分享面板点击「更新」重新发布，不会自动同步。试用有效期等信息以分享面板实际提示为准。

## 项目结构

```
onepage-english/
├── index.html
├── css/            # tokens / base / components / pages / animations
├── js/
│   ├── app.js      # 路由与页面
│   ├── storage.js  # LocalStorage（schemaVersion=1）
│   ├── data-loader.js
│   ├── audio.js    # MP3片段 + TTS + 提示音
│   ├── mascot.js   # 品牌IP「小纸页」SVG组件
│   ├── learning-engine.js  # 每日计划
│   ├── review-engine.js    # 错词与间隔复习
│   ├── statistics.js
│   ├── word-gloss.js       # 本地逐词点按释义组件
│   └── levels/     # 五个关卡模块
├── data/           # 全部学习内容与本地词典（JSON，与程序分离）
├── assets/
│   ├── illustrations/      # 插画资源
│   ├── icons/              # 品牌Logo（左上角标识/favicon）
│   └── audio/              # 教材MP3
├── tools/enrich_textbook.py # 教研内容合并与题库生成
├── tools/audio-review.html # 音频时间戳可视化校对工具
└── tests/                  # 数据、词典、逻辑、教材五关与音频工具测试
```
