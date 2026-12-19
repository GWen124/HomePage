import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const fontsDir = path.resolve(rootDir, 'public/fonts');

// 同一字体存在多种格式时的优先顺序（现代浏览器优先 woff2）
const FONT_EXTENSIONS = ['.woff2', '.woff', '.ttf', '.otf'] as const;

/**
 * 扫描 public/fonts，生成「字体名 → 实际文件名」清单并注入客户端。
 * 这样运行时可以直接加载真实存在的那个格式，不会因为猜扩展名产生一串 404。
 * 新增/删除字体文件后需要重启开发服务器或重新构建。
 */
function createFontManifest(): Record<string, string> {
  const manifest: Record<string, string> = {};
  if (!fs.existsSync(fontsDir)) return manifest;

  const files = fs.readdirSync(fontsDir);

  for (const extension of FONT_EXTENSIONS) {
    for (const file of files) {
      if (path.extname(file).toLowerCase() !== extension) continue;

      const familyName = path.basename(file, path.extname(file));
      if (!(familyName in manifest)) {
        manifest[familyName] = file;
      }
    }
  }

  return manifest;
}

export default defineConfig({
  // 部署在自定义域名根路径时保持默认即可；
  // 部署到 https://<user>.github.io/<repo>/ 时使用 BASE_PATH=/<repo>/ npm run build
  base: process.env.BASE_PATH || '/',
  plugins: [vue()],
  define: {
    __FONT_MANIFEST__: JSON.stringify(createFontManifest())
  },
  build: {
    outDir: 'dist'
  }
});
