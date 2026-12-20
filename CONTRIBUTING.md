# 贡献指南

欢迎报告问题、提交修复和改进离线阅读体验。问题和贡献通过 [GitHub](https://github.com/EwigMidori/afterdot) 跟踪。

- 报告问题时提供应用版本、系统、文件格式、复现步骤和预期结果。只上传具有分享权的测试文件。
- 保持改动与问题范围一致，复用现有接口及数据格式，检查已有书籍和本地备份的兼容性。
- 按 [README](README.md) 安装依赖并运行检查。涉及分页、选文、导入或备份的改动应在对应原生平台验证。
- 原创代码贡献按 MPL-2.0 授权，贡献者应有权提供其改动。第三方内容保留原版权和许可。

## 重建离线词典

仓库中的 public/dicts 已包含分片数据。只有修改词典提取规则或更新数据源时才需要重建。

在 artifacts/.work/data/ 准备原始文件。

| 文件 | 来源 |
| --- | --- |
| ecdict.csv、ecdict-license.txt | [ECDICT](https://github.com/skywind3000/ECDICT) 及其许可 |
| ja-sample.jsonl | 从 [Kaikki 中文维基词典提取数据](https://kaikki.org/zhwiktionary/) 选择的日文条目，JSONL 格式 |
| jlpt.zip | [JLPT_Vocabulary](https://github.com/Bluskyo/JLPT_Vocabulary)，含原许可 |

执行 npm run dicts 更新全部数据，也可使用 npm run dicts -- en 或 npm run dicts -- ja 单独更新某一语言。对照原始资源与生成的 LICENSE.txt，核查词条、读音和分级数据。保留各来源的署名及许可。

## 阅读器回归

[整书测试说明](tools/bench/README.md) 提供可公开获取的外部测试书及运行方法。项目日常测试采用 Vitest、Playwright 和 Rust 单元测试。
