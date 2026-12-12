# 冬夜来信

[打开粒子圣诞树](https://linwwzz.github.io/winter-night/) · [直接看照片转场](https://linwwzz.github.io/winter-night/?v=fullscreen-500#photo-demo)

打开页面后自动演示圣诞树、星光、花环、爱心和照片。点击底部按钮或开启手势即可手动控制。电脑端点击右上角「全屏显示」，按 Esc 退出全屏。

## 手势与相册

点击右上角「开启手势」并允许摄像头访问。张开手掌让粒子散开，握拳聚成树，伸出三指变成花环，指尖比心变成爱心。拇指与食指捏合翻照片，剪刀手关闭照片。

点击「自定义相册」添加和排序照片。摄像头画面在浏览器内处理，自选照片只保存在当前浏览器中。网站自带八张 AI 生成的节日示例图。

## 本地运行

使用静态服务器从项目根目录提供网页，例如运行 `python -m http.server 8000` 后访问 `http://localhost:8000/`。修改 `src/` 下的 JavaScript 后，运行 `npm install` 和 `npm run build` 重新生成 `app.js`。

渲染使用 Three.js，手势识别使用 MediaPipe Tasks Vision。许可说明见 [Three.js](./Three.js-LICENSE.txt) 和 [MediaPipe](./MediaPipe-LICENSE.txt)。
