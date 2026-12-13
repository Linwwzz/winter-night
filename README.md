# 冬夜来信

[打开粒子圣诞树](https://linwwzz.github.io/winter-night/?v=blue-sleigh) · [直接看照片转场](https://linwwzz.github.io/winter-night/?v=blue-sleigh#photo-demo)

打开页面后自动演示圣诞树、星光、蓝金色圣诞礼盒、跳动的爱心和照片。两只驯鹿拉着雪橇从夜空飞过，圣诞老人沿途撒下小礼物。点击底部形态按钮或开启手势即可手动控制。电脑端点击右上角「全屏显示」，按 Esc 退出全屏。

底部「音乐」可以开关音乐盒版《铃儿响叮当》。浏览器限制自动播放时，轻触页面即可开始播放。静音选择会保存在当前浏览器中。

## 手势与相册

点击右上角「开启手势」并允许摄像头访问。手部关键点和连线会叠加在摄像头预览上。让手掌在舒适的距离稍停片刻，靠近镜头放大，远离镜头缩小。张开手掌让粒子散开，握拳聚成树，伸出食指、中指和无名指变成礼盒，指尖比心变成爱心。拇指与食指捏合翻照片，剪刀手关闭照片。

点击「自定义相册」添加和排序照片。摄像头画面在浏览器内处理，自选照片只保存在当前浏览器中。网站自带八张 AI 生成的节日示例图。

## 本地运行

使用静态服务器从项目根目录提供网页，例如运行 `python -m http.server 8000` 后访问 `http://localhost:8000/`。修改 `src/` 下的 JavaScript 后，运行 `npm install` 和 `npm run build` 重新生成 `app.js`。

渲染使用 Three.js，手势识别使用 MediaPipe Tasks Vision。许可说明见 [Three.js](./Three.js-LICENSE.txt) 和 [MediaPipe](./MediaPipe-LICENSE.txt)。
