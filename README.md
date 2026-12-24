# chi3d (`xnye.chi3d`) v1.0.0

ReveriePaint 本地 3D 人偶、解剖、布料与打光参考工坊插件。

- 插件说明：[中文](plugin/README.zh-CN.md) | [English](plugin/README.md)
- 开源协议：[MIT](LICENSE)

## 目录结构

```text
chi3d/
├─ .gitmodules              # 官方 ReveriePaint 稀疏子模块（用于打包校验）
├─ pack.sh                  # 调用 pack_plugin.py 校验并打包 plugin/
├─ preview.html             # 本地 ReveriePaint 宿主模拟预览台
├─ benchmark.html           # 头身比刻度、DrawCall 与姿态耗时验证台
├─ vendor/reverie-paint/    # git submodule（浅克隆 + 稀疏检出）
├─ plugin/                  # 打入 .revplugin 根目录的插件源码
│  ├─ manifest.json
│  ├─ settings.json
│  ├─ icon.png
│  ├─ README.md
│  ├─ README.zh-CN.md
│  ├─ i18n/zh-CN.json
│  ├─ scripts/main.js
│  └─ ui/
└─ dist/                    # 打包产物目录（不入 git）
```

## 拉取子模块与打包

```bash
git submodule update --init --depth 1 vendor/reverie-paint
git -C vendor/reverie-paint sparse-checkout set --no-cone \
  .agents/skills docs/plugin plugin-samples app/src/main/java/com/reverie/paint/model/plugin
```

打包命令（Windows PowerShell）：
```powershell
python vendor/reverie-paint/.agents/skills/reverie-plugin-dev/scripts/pack_plugin.py --pack .
```

或使用 `bash ./pack.sh`，产物输出至 `./dist/xnye.chi3d.revplugin`。
