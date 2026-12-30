# Hover Lab · 姿态悬停实验室

**[在线演示首页](https://arcticg-ai.github.io/Revolutionary-Heuristic-Learning/)**　·　[多姿态悬停](https://arcticg-ai.github.io/Revolutionary-Heuristic-Learning/hover/)　·　[360° 前空翻](https://arcticg-ai.github.io/Revolutionary-Heuristic-Learning/flip/)

点击下图进入悬停实验。选择倒悬、侧悬或复合姿态，左右拖动飞行器切换机位。点击画面右上角的「机场」切换到湖谷。自定义目标角时可自由旋转姿态仪，点击误差曲线可查看对应时刻的控制量。

[![山间机场上方的多姿态悬停实验，点击进入在线演示](docs/online.webp)](https://arcticg-ai.github.io/Revolutionary-Heuristic-Learning/hover/)

[Python 控制核心](hover_core.py) · [浏览器算例](demo/control.js)

<details>

<summary>离线版与动画预览</summary>

[下载完整演示](https://github.com/Arcticg-ai/Revolutionary-Heuristic-Learning/archive/refs/heads/main.zip)，解压后双击根目录的 `index.html`。

![Hover Lab 合成演示，展示翻转、脉冲扰动、持续载荷以及开启和关闭积分补偿的误差曲线](docs/preview.webp)

</details>

## 先做一次对照实验

1. 选「倒悬」，保留默认参数。观察机身翻转和两侧桨盘的朝向。点击右上角「姿态仪」，彩色轴表示当前姿态，浅色虚线指向最终目标。姿态误差按当前时刻的**参考姿态**计算。
2. 观察第 4 秒的短脉冲和第 7 秒的持续载荷。载荷加入时，驱动效率也按滑块设定下降。调整「模型参数偏差」会同时改变响应时间、驱动增益和未补偿加速度。
3. 在第 9 秒暂停，切换「积分补偿」。两条曲线使用完全相同的扰动，青色实线开启积分，橙色虚线关闭积分。开关决定姿态仪、数字读数和控制分解跟随哪条曲线。
4. 选择位置或转动通道，查看累计误差、瞬时误差、变化率、驱动估计和限幅修正对输出的贡献。点击「施加一次冲击」可追加脉冲。「重置」恢复默认实验。

默认合成算例的读数如下。脉冲强度为 65%，驱动效率衰减为 22%，参数偏差为 +15%。

| 时刻 | 位置偏移 · 开启积分 | 位置偏移 · 关闭积分 | 姿态误差 · 开启积分 | 姿态误差 · 关闭积分 |
| --- | ---: | ---: | ---: | ---: |
| 4.47 s | 2.90 cm | 3.49 cm | 1.82° | 2.08° |
| 7.70 s | 3.71 cm | 4.58 cm | 2.24° | 2.52° |
| 9.00 s | 0.02 cm | 4.16 cm | 0.01° | 2.26° |

**回放原理**　飞行器画面按参考姿态预渲染，坐标轴、姿态仪、读数和曲线显示受扰后的状态。浏览器独立求解六个简化误差通道，采用四元数短弧参考和定常线性二次积分控制（LQI）。

### 回放和数据

- `空格` 播放或暂停，`←` 和 `→` 移动 0.1 秒，`Esc` 退出放大视图。可在地址末尾添加 `?t=4.47`，打开时直接定位到指定秒数。
- 「导出 CSV」保存 12 秒内的 1,201 个采样点，含两组误差、当前姿态和所选通道的逐项贡献。`source` 均为 `synthetic`，通道 0–2 为平移 XYZ，3–5 为转动 XYZ。
- 回放、绘图和导出均在浏览器本地完成。若浏览器限制本地脚本，在项目根目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，然后打开 [本地页面](http://127.0.0.1:8000/)。

## Python 控制核心

[hover_core.py](hover_core.py) 提供与机型解耦的时变控制器。参考姿态用旋转矩阵表示，角误差取相对旋转的旋转向量。每步将上一步的滤波状态和积分量转换到当前参考系，更新限幅积分，计算反馈并调用外部约束函数。

| 接口 | 作用 |
| --- | --- |
| `rotations(target_wxyz, samples)` | 由单位四元数生成从水平姿态出发的短弧参考 |
| `lead(trim, lag, dt)` | 对配平序列加入一阶超前补偿，末端保持原配平量 |
| `lqi(A, B, Q, R)` | 用终端离散 Riccati 解初始化反向递推，得到各时刻的反馈增益 |
| `Schedule` | 给定参考、前馈、增益、固定点、偏置、执行器衰减和积分边界 |
| `Tracker.step(observation)` | 每次接收一帧观测，返回当前指令。参考用尽后保持最后一帧 |
| `Tracker.trace` | 分别给出前馈、积分、位姿、速率、执行器、载荷与限幅贡献，向量之和等于返回指令 |

观测按世界系位置 3 维、`wxyz` 单位四元数 4 维、世界系速度 3 维、机体系角速度 3 维排列。反馈状态按积分 6 维、位姿误差 6 维、速度和角速度误差 6 维、执行器估计 M 维排列。输入矩阵需与这个状态定义一致。

以下示例用 [测试中的六个独立通道](test_core.py) 检查一次反馈和各项贡献。使用具体平台时，由调用方提供可行的参考轨迹、配平、增益和指令约束。仓库不包含飞行器仿真模型、工程图、原始网格、标定参数或试验数据。

```python
import numpy as np
from hover_core import Tracker
from test_core import clip, sample_plan

tracker = Tracker(sample_plan(), np.zeros(6), clip)
measurement = [0.1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]
command = tracker.step(measurement)
print(command, tracker.trace)
np.testing.assert_allclose(sum(tracker.trace.values()), command)
```

## 运行测试

浏览器演示无需安装依赖。Python 测试需要 NumPy 和 SciPy，JavaScript 测试使用 Node.js 18 或更新版本的内置测试工具。

```sh
python3 -m pip install -r requirements.txt
python3 -m unittest -v test_core
node demo/test.js
```

测试覆盖姿态转换、四元数符号一致性、Riccati 增益、积分限幅、控制分解、扰动时序和参数边界。
