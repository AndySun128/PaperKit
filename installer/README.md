# 构建 Windows x64 安装器

在 Git 仓库根目录使用 Windows x64、.NET Framework 4.8 和 Python 3.14。安装 Pillow 与 PyMuPDF，按本机实际版本调整 runtime_pack.py 中的 dist-info 路径。生成器按 Git 跟踪的文件清单打包应用。

1. 创建 work 目录，将 Tectonic Windows x64 可执行文件放在 work/tectonic.exe，准备好 work/texcache 离线宏包缓存。可用安装脚本生成的 data/texcache 副本。
2. 执行 python installer/runtime_pack.py 生成运行环境压缩包。
3. 执行 python installer/make_exe.py，安装程序输出到 outputs/PaperKit-Setup.exe。

缓存和运行环境不纳入版本控制。分发前请核查 Python、PyMuPDF、Pillow、Tectonic、字体及其他第三方依赖的许可。
