import fs from 'fs';
import path from 'path';

const src = path.resolve('dist-desktop', 'desktop.html');
const dest = path.resolve('dist-desktop', 'index.html');

if (fs.existsSync(src)) {
  fs.renameSync(src, dest);
}
